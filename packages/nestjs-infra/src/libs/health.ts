import { Controller, Get, SetMetadata } from '@nestjs/common';

/** Metadata key read by authentication guards to skip public routes. */
export const IS_PUBLIC_ROUTE = 'exodus:is-public-route';

/** Marks a route or controller as reachable without authentication. */
export const Public = () => SetMetadata(IS_PUBLIC_ROUTE, true);

/** Liveness endpoint shared by every service: `GET /health`. */
@Controller('health')
@Public()
export class HealthController {
  @Get()
  check() {
    return { status: 'ok' };
  }
}
