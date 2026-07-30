import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TasksService } from './tasks.service';
import { AuthUser, CurrentUser } from '../../common/decorators/current-user.decorator';
import { CreateTaskDto, MoveTaskDto, QueryTasksDto, UpdateTaskDto } from './dto/tasks.dto';

@ApiTags('tasks')
@ApiBearerAuth()
@Controller()
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get('tasks/mine')
  @ApiOperation({ summary: 'List tasks assigned to the current user across projects' })
  myTasks(@CurrentUser() user: AuthUser, @Query() query: QueryTasksDto) {
    return this.tasks.myTasks(user.id, query);
  }

  @Get('projects/:projectId/tasks')
  @ApiOperation({ summary: 'List project tasks with filters, sorting & pagination' })
  findAll(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
    @Query() query: QueryTasksDto,
  ) {
    return this.tasks.findAllForProject(projectId, user.id, query);
  }

  @Get('projects/:projectId/board')
  @ApiOperation({ summary: 'Get the kanban board grouped by column' })
  board(@CurrentUser() user: AuthUser, @Param('projectId') projectId: string) {
    return this.tasks.board(projectId, user.id);
  }

  @Post('projects/:projectId/tasks')
  @ApiOperation({ summary: 'Create a task or subtask' })
  create(
    @CurrentUser() user: AuthUser,
    @Param('projectId') projectId: string,
    @Body() dto: CreateTaskDto,
  ) {
    return this.tasks.create(projectId, user.id, dto);
  }

  @Get('tasks/:id')
  @ApiOperation({ summary: 'Get task details with subtasks, attachments & activity' })
  findOne(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.tasks.findOne(id, user.id);
  }

  @Patch('tasks/:id')
  @ApiOperation({ summary: 'Update a task' })
  update(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: UpdateTaskDto) {
    return this.tasks.update(id, user.id, dto);
  }

  @Patch('tasks/:id/move')
  @ApiOperation({ summary: 'Move a task on the kanban board (status + position)' })
  move(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: MoveTaskDto) {
    return this.tasks.move(id, user.id, dto);
  }

  @Delete('tasks/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a task' })
  async remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    await this.tasks.remove(id, user.id);
    return { success: true };
  }
}
