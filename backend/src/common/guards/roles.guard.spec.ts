import { describe, expect, it } from 'vitest';
import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '../../generated/prisma/client.js';
import { Roles } from '../decorators/roles.decorator.js';
import { Public } from '../decorators/public.decorator.js';
import { RolesGuard } from './roles.guard.js';

class Controller {
  @Roles(Role.ADMIN)
  restricted(this: void) {}

  open(this: void) {}

  @Public()
  @Roles(Role.ADMIN)
  publicWithClassRole(this: void) {}
}

describe('RolesGuard', () => {
  const controller = new Controller();
  const guard = new RolesGuard(new Reflector());
  const context = (handler: () => void, roles: Role[]) => ({
    getHandler: () => handler,
    getClass: () => Controller,
    switchToHttp: () => ({ getRequest: () => ({ user: { roles } }) }),
  }) as unknown as ExecutionContext;

  it('ADMIN rolini qabul qiladi', () => {
    expect(guard.canActivate(context(controller.restricted, [Role.ADMIN]))).toBe(true);
  });

  it('boshqa rolni 403 bilan rad etadi', () => {
    expect(() => guard.canActivate(context(controller.restricted, [Role.CASHIER]))).toThrow(ForbiddenException);
  });

  it('rol belgilanmagan endpointni autentifikatsiyalangan foydalanuvchiga ochadi', () => {
    expect(guard.canActivate(context(controller.open, [Role.DOCTOR]))).toBe(true);
  });

  it('ochiq endpointda rol tekshirmaydi', () => {
    expect(guard.canActivate(context(controller.publicWithClassRole, []))).toBe(true);
  });
});
