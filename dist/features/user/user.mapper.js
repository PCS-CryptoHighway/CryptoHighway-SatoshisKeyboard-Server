"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toCreateCommand = toCreateCommand;
exports.toUpdateCommand = toUpdateCommand;
const error_1 = require("../../core/types/error");
/** İstekten CreateUserCommand üretir. */
function toCreateCommand(req) {
    const user = req.user;
    if (!user)
        throw new error_1.HttpError(401, 'Unauthorized');
    const { platform, username, avatarUrl, name, birthDate } = req.body;
    const email = user.email;
    const id = user.uid;
    if (!email) {
        throw new error_1.HttpError(400, 'Email is required in token');
    }
    const identitiesFromToken = user.firebase?.identities;
    const identities = identitiesFromToken && Object.keys(identitiesFromToken).length > 0
        ? identitiesFromToken
        : { email: [email] };
    // 17+ yaş doğrulaması
    if (!birthDate) {
        throw new error_1.HttpError(400, 'Birth date is required');
    }
    const birthDateParsed = new Date(birthDate);
    if (isNaN(birthDateParsed.getTime())) {
        throw new error_1.HttpError(400, 'Invalid birth date');
    }
    const ageDiff = Date.now() - birthDateParsed.getTime();
    const ageYears = ageDiff / (365.25 * 24 * 60 * 60 * 1000);
    if (ageYears < 17) {
        throw new error_1.HttpError(403, 'You must be at least 17 years old to use this app');
    }
    const command = {
        id,
        username,
        email,
        status: 'ACTIVE',
        provider: user.firebase.sign_in_provider,
        identities,
        platform,
        avatarUrl: avatarUrl,
        isVerified: user.email_verified ?? false,
        name,
        birthDate: birthDateParsed,
    };
    return command;
}
/** İstekten UpdateUserCommand üretir. */
function toUpdateCommand(req) {
    const { avatarUrl, name, roles } = req.body;
    const { id } = req.params;
    const command = {
        id,
        avatarUrl,
        name,
        roles,
    };
    return command;
}
//# sourceMappingURL=user.mapper.js.map