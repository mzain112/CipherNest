// utils/tenantGuard.js
// Application-level twin of the composite foreign keys in the SQL schema.
// Sequelize associations use single-column FKs, so we re-check tenant ownership
// in model hooks. The database composite FKs remain the final safety net.

const AppError = require('./AppError');


exports.assertSameOrg = async (Model, id, organizationId, label, options = {}) => {
  if (id === null || id === undefined) return; // nullable reference
  const row = await Model.findOne({
    where: { id },
    attributes: ['id', 'organizationId'],
    transaction: options.transaction,
  });
  if (!row || String(row.organizationId) !== String(organizationId)) {
    throw new AppError(`${label} does not belong to this organization.`, 400);
  }
};



