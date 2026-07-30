import { Module } from '@nestjs/common';
import { ProjectsController } from './projects.controller';
import { InvitationsController } from './invitations.controller';
import { ProjectsService } from './projects.service';
import { InvitationsService } from './invitations.service';

@Module({
  controllers: [ProjectsController, InvitationsController],
  providers: [ProjectsService, InvitationsService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
