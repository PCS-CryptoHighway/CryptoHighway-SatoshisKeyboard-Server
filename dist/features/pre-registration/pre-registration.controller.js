"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.preRegistrationRequestHandler = preRegistrationRequestHandler;
exports.preRegistrationVerifyHandler = preRegistrationVerifyHandler;
exports.getPreRegistrationsHandler = getPreRegistrationsHandler;
const pre_registration_service_1 = require("./pre-registration.service");
const pre_registration_schema_1 = require("./pre-registration.schema");
const schema_1 = require("../../core/types/schema");
async function preRegistrationRequestHandler(req, res, next) {
    try {
        const { email } = pre_registration_schema_1.preRegistrationRequestSchema.parse(req).body;
        await (0, pre_registration_service_1.preRegistrationRequest)(email);
        res.status(202).send({ ok: true, message: 'Pre registration request sent' });
    }
    catch (error) {
        next(error);
    }
}
async function preRegistrationVerifyHandler(req, res, next) {
    const wantsJson = req.query?.format === 'json' || req.accepts(['html', 'json']) === 'json';
    try {
        const { email, token } = pre_registration_schema_1.preRegistrationVerifySchema.parse(req).query;
        await (0, pre_registration_service_1.preRegistrationVerify)(email, token);
        if (wantsJson) {
            res.status(200).send({ ok: true, message: 'Pre registration verified' });
            return;
        }
        res.redirect(302, process.env.WEB_HOME_URL);
        return;
    }
    catch (error) {
        if (wantsJson) {
            const code = error?.statusCode ?? 400;
            res.status(code).send({ ok: false, message: error?.message ?? 'Verification failed' });
            return;
        }
        res.redirect(302, process.env.WEB_HOME_URL);
        return;
    }
}
async function getPreRegistrationsHandler(req, res, next) {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, pre_registration_service_1.getPreRegistrations)(query);
        res.status(200).send(result);
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=pre-registration.controller.js.map