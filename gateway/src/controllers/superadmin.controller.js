const { fn, col, Op } = require('sequelize');
const db = require('../models');
const store = require('../../configStore');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { parseId, pick } = require('../utils/params');
const { randomToken } = require('../utils/tokens');
const { createInviteLink } = require('../utils/invite');
const { audit } = require('../utils/audit');
const { addApi } = require('../services/apiSetup');
const { latestActivity } = require('../services/activity');

const { sequelize, Organization, OrganizationMember, User, Service, ApiRoute, Policy, ApiConsumer, ApiKey, ConsumerRole, RequestLog, ConfigVersion } = db;

const countByOrg = async (Model, where = {}) => {
  const rows = await Model.findAll({
    attributes: ['organizationId', [fn('COUNT', col('id')), 'n']],
    where: { organizationId: { [Op.ne]: null }, ...where }, group: ['organizationId'], raw: true,
  });
  return new Map(rows.map((r) => [String(r.organizationId), Number(r.n)]));
};

const findOrg = async (id) => {
  const org = await Organization.findByPk(parseId(id, 'organization id'));
  if (!org) throw new AppError('Organization not found.', 404);
  return org;
};

const createAdmin = async (organizationId, { name, email }, transaction) => {
  if (await User.count({ where: { email: String(email ?? '').trim().toLowerCase() }, transaction })) {
    throw new AppError('A user with this email already exists.', 409);
  }
  // Random password nobody knows; the admin picks a real one through the invite link
  const user = await User.create({ name, email, password: randomToken() }, { transaction });
  await OrganizationMember.create({ organizationId, userId: user.id, role: 'TENANT_ADMIN' }, { transaction });
  return user;
};

// GET /api/superadmin/activity   (traffic of every company)
exports.activity = asyncHandler(async (req, res) => {
  res.json(await latestActivity({}, req.query.decision));
});

// GET /api/superadmin/organizations
exports.listOrganizations = asyncHandler(async (req, res) => {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [orgs, requests, blocked] = await Promise.all([
    Organization.findAll({
      order: [['createdAt', 'DESC']],
      include: [
        {
          model: OrganizationMember, as: 'members', attributes: ['role'],
          include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'lastLoginAt'] }],
        },
        // `separate` avoids multiplying rows when joining several lists
        { model: Service, as: 'services', separate: true, attributes: ['organizationId', 'baseUrl'], order: [['id', 'ASC']] },
        { model: ApiRoute, as: 'routes', separate: true, attributes: ['organizationId', 'method', 'gatewayPath'], order: [['gatewayPath', 'ASC']] },
      ],
    }),
    countByOrg(RequestLog, { createdAt: { [Op.gte]: since } }),
    countByOrg(RequestLog, { createdAt: { [Op.gte]: since }, decision: { [Op.in]: ['denied', 'rate_limited'] } }),
  ]);

  res.json({
    organizations: orgs.map((o) => ({
      id: o.id, name: o.name, slug: o.slug, status: o.status, contactEmail: o.contactEmail, createdAt: o.createdAt,
      admins: o.members.map((m) => ({ ...m.user.get(), role: m.role })),
      urls: o.services.map((s) => s.baseUrl),
      endpoints: o.routes.map((r) => ({ method: r.method, path: r.gatewayPath })),
      requests24h: requests.get(String(o.id)) || 0,
      blocked24h: blocked.get(String(o.id)) || 0,
    })),
  });
});

// POST /api/superadmin/organizations   (company + its first client admin, optionally its URL and endpoints)
exports.createOrganization = asyncHandler(async (req, res) => {
  const { name, slug, contactEmail, adminName, adminEmail, baseUrl, endpoints } = req.body ?? {};

  const { org, admin } = await sequelize.transaction(async (transaction) => {
    const org = await Organization.create(
      { name, slug, contactEmail: contactEmail || adminEmail, status: 'active', createdBy: req.user.id }, { transaction });
    const admin = await createAdmin(org.id, { name: adminName, email: adminEmail }, transaction);
    if (baseUrl || endpoints?.length) await addApi(org.id, { baseUrl, endpoints }, transaction);
    await ConfigVersion.publish(org.id, 'org_created', req.user.id, { transaction });
    return { org, admin };
  });

  store.invalidate(org.slug);
  audit(req, 'organization.create', 'organization', org.id, { organizationId: org.id, meta: { slug: org.slug } });
  res.status(201).json({ organization: org, inviteLink: await createInviteLink(admin.id) });
});

// PATCH /api/superadmin/organizations/:id   (the slug is part of the customer's URLs, so it can't change)
exports.updateOrganization = asyncHandler(async (req, res) => {
  const org = await findOrg(req.params.id);
  const changes = pick(req.body, ['name', 'contactEmail', 'status']);

  await sequelize.transaction(async (transaction) => {
    await org.update(changes, { transaction });
    await ConfigVersion.publish(org.id, 'org_updated', req.user.id, { transaction });
  });

  store.invalidate(org.slug);
  audit(req, 'organization.update', 'organization', org.id, { organizationId: org.id, meta: changes });
  res.json({ organization: org });
});

// DELETE /api/superadmin/organizations/:id
// Removes the company, its whole configuration and its admins' accounts. Request logs, security events
// and audit logs stay in the database as a security record.
exports.deleteOrganization = asyncHandler(async (req, res) => {
  const org = await findOrg(req.params.id);

  await sequelize.transaction(async (transaction) => {
    const ofOrg = { where: { organizationId: org.id }, transaction };
    const userIds = (await OrganizationMember.findAll({ ...ofOrg, attributes: ['userId'] })).map((m) => m.userId);

    // Order matters: rows that point to others go first. Endpoint-policy links and role rules cascade.
    for (const Model of [ApiKey, ApiRoute, Policy, ConsumerRole, Service, ApiConsumer, ConfigVersion, OrganizationMember]) {
      await Model.destroy(ofOrg);
    }

    // Keep people who also belong to another company, and never touch a super admin
    const elsewhere = (await OrganizationMember.findAll({ where: { userId: userIds }, attributes: ['userId'], transaction }))
      .map((m) => m.userId);
    await User.destroy({
      where: { id: userIds.filter((id) => !elsewhere.includes(id)), platformRole: 'NONE' }, transaction,
    });
    await org.destroy({ transaction });
  });

  store.invalidate(org.slug);
  audit(req, 'organization.delete', 'organization', org.id, { organizationId: org.id, meta: { name: org.name, slug: org.slug } });
  res.status(204).end();
});

// POST /api/superadmin/organizations/:id/endpoints
exports.addEndpoints = asyncHandler(async (req, res) => {
  const org = await findOrg(req.params.id);
  const { baseUrl, endpoints } = req.body ?? {};
  await sequelize.transaction(async (transaction) => {
    await addApi(org.id, { baseUrl, endpoints }, transaction);
    await ConfigVersion.publish(org.id, 'endpoints_added', req.user.id, { transaction });
  });
  store.invalidate(org.slug);
  audit(req, 'organization.add_endpoints', 'organization', org.id, { organizationId: org.id, meta: { baseUrl, endpoints } });
  res.status(201).json({ status: 'success' });
});

// POST /api/superadmin/organizations/:id/admins
exports.addAdmin = asyncHandler(async (req, res) => {
  const org = await findOrg(req.params.id);
  const admin = await sequelize.transaction((t) =>
    createAdmin(org.id, { name: req.body?.name, email: req.body?.email }, t));
  audit(req, 'organization.add_admin', 'user', admin.id, { organizationId: org.id });
  res.status(201).json({ inviteLink: await createInviteLink(admin.id) });
});

// POST /api/superadmin/organizations/:id/admins/:userId/invite   (new link: lost invite or forgotten password)
exports.reinviteAdmin = asyncHandler(async (req, res) => {
  const org = await findOrg(req.params.id);
  const userId = parseId(req.params.userId, 'user id');
  if (!(await OrganizationMember.count({ where: { organizationId: org.id, userId } }))) {
    throw new AppError('Admin not found in this organization.', 404);
  }
  audit(req, 'organization.reinvite_admin', 'user', userId, { organizationId: org.id });
  res.json({ inviteLink: await createInviteLink(userId) });
});
