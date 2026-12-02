import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, Matches, Max, Min, ValidateIf } from 'class-validator';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** api.md 3: ScheduleDay. weekday: 1 = Dushanba ... 7 = Yakshanba */
export class ScheduleDayDto {
  @ApiProperty({ minimum: 1, maximum: 7, example: 1 })
  @IsInt()
  @Min(1)
  @Max(7)
  weekday!: number;

  @ApiProperty({ example: true })
  @IsBoolean()
  isWorking!: boolean;

  @ApiProperty({ type: String, nullable: true, example: '09:00' })
  @ValidateIf((d: ScheduleDayDto) => d.isWorking)
  @Matches(HHMM, { message: "Vaqt HH:mm ko'rinishida bo'lsin" })
  startTime!: string | null;

  @ApiProperty({ type: String, nullable: true, example: '18:00' })
  @ValidateIf((d: ScheduleDayDto) => d.isWorking)
  @Matches(HHMM, { message: "Vaqt HH:mm ko'rinishida bo'lsin" })
  endTime!: string | null;
}
