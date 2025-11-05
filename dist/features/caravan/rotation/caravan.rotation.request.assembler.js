"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.toCreateCommand = toCreateCommand;
const configuration_service_1 = require("../../configuration/configuration.service");
const caravan_rotation_utils_1 = require("./caravan.rotation.utils");
async function toCreateCommand(props) {
    const { data } = await (0, configuration_service_1.getConfigurationByKey)('caravan.rotation');
    const rotationConfig = data;
    const { startHour, durationDays } = rotationConfig[props.type];
    const startsAtDate = (0, caravan_rotation_utils_1.setUtcHour)(props.startsAt, startHour);
    const endsAtDate = (0, caravan_rotation_utils_1.addExactDaysUtc)(startsAtDate, durationDays);
    const createCommand = {
        type: props.type,
        startsAt: startsAtDate.toISOString(),
        endsAt: endsAtDate.toISOString(),
    };
    return createCommand;
}
//# sourceMappingURL=caravan.rotation.request.assembler.js.map