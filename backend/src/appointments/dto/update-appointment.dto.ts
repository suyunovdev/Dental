import { PartialType, PickType } from '@nestjs/swagger';
import { CreateAppointmentDto } from './create-appointment.dto.js';

export class UpdateAppointmentDto extends PartialType(
  PickType(CreateAppointmentDto, ['startAt', 'endAt', 'doctorId', 'chairId', 'note'] as const),
) {}
