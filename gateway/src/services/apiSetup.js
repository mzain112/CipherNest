// Rules for endpoints, shared by the client admin and super admin APIs.
const { Op } = require('sequelize');
const { Service, ApiRoute } = require('../models');
const AppError = require('../utils/AppError');

const paramNames = (path) => String(path).split('/').filter((s) => s.startsWith(':')).map((s) => s.slice(1));
const shape = (path) => String(path).replace(/\/:[^/]+/g, '/:').replace(/(.)\/$/, '$1');

const checkRoute = async (route, transaction) => {
  const names = paramNames(route.gatewayPath);
  if (names.some((n) => !/^[A-Za-z0-9_]+$/.test(n))) throw new AppError('Path parameters may use only letters, numbers and _.', 422);
  if (new Set(names).size !== names.length) throw new AppError('Each path parameter must have a different name.', 422);
  const unknown = [...String(route.upstreamPath).matchAll(/:([A-Za-z0-9_]+)/g)].find((m) => !names.includes(m[1]));
  if (unknown) throw new AppError(`Backend path uses ${unknown[0]}, which is not in the public path.`, 422);

  // /users/:id and /users/:userId match the same requests, so only one may exist
  const others = await ApiRoute.findAll({
    where: {
      organizationId: route.organizationId, method: route.method ?? null,
      ...(route.id ? { id: { [Op.ne]: route.id } } : {}),
    },
    attributes: ['gatewayPath'], transaction,
  });
  const clash = others.find((o) => shape(o.gatewayPath) === shape(route.gatewayPath));
  if (clash) throw new AppError(`This conflicts with the existing endpoint ${route.method} ${clash.gatewayPath}.`, 409);
};

// Super admin shortcut: the company's URL plus simple endpoints ({ method, path }).
// Each path is the same on the gateway and on the company's backend; the client admin can change that later.
const addApi = async (organizationId, { baseUrl, endpoints = [] }, transaction) => {
  if (typeof baseUrl !== 'string' || !baseUrl.trim()) throw new AppError('Enter the company URL.', 422);
  if (!Array.isArray(endpoints) || endpoints.length > 50) throw new AppError('Add at most 50 endpoints at a time.', 422);

  const url = baseUrl.trim().replace(/\/+$/, '');
  const service =
    (await Service.findOne({ where: { organizationId, baseUrl: url }, transaction })) ??
    (await Service.create({ organizationId, baseUrl: url, name: url.replace(/^https:\/\//i, '').slice(0, 120) }, { transaction }));

  for (const e of endpoints) {
    const route = ApiRoute.build({
      organizationId, serviceId: service.id, method: e?.method, gatewayPath: e?.path, upstreamPath: e?.path,
    });
    await route.validate();
    await checkRoute(route, transaction);
    await route.save({ transaction });
  }
};

module.exports = { checkRoute, addApi };
