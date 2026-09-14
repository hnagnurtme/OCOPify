import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import type { ApiResponse, HealthStatus } from '@repo/shared-types';

import { HealthService } from './health.service.js';

@ApiTags('health')
@Controller()
export class HealthController {
  constructor(@Inject(HealthService) private readonly healthService: HealthService) {}

  @Get('healthz')
  @ApiOperation({ summary: 'Liveness check' })
  getLiveness(): ApiResponse<HealthStatus> {
    return { data: this.healthService.getStatus() };
  }

  @Get('readyz')
  @ApiOperation({ summary: 'Readiness check' })
  getReadiness(): ApiResponse<HealthStatus> {
    return { data: this.healthService.getStatus() };
  }
}
