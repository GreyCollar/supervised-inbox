import {
  AllowNull,
  BelongsTo,
  Column,
  DataType,
  Default,
  ForeignKey,
  HasMany,
  IsIn,
  Model,
  PrimaryKey,
  Table,
} from "@canmingir/link-express/sequelize";
import Agent from "./Agent";
import Step from "./Step";

export type TaskStatus = "IN_PROGRESS" | "COMPLETED" | "FAILED";

export interface InheritedStep {
  action: string;
}

@Table({
  tableName: "Task",
  timestamps: false,
  underscored: true,
})
class Task extends Model {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @AllowNull(false)
  @Column(DataType.TEXT)
  declare description: string;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare result: string | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare comment: string | null;

  @AllowNull(false)
  @Default("IN_PROGRESS")
  @IsIn([["IN_PROGRESS", "COMPLETED", "FAILED"]])
  @Column(DataType.STRING)
  declare status: TaskStatus;

  @ForeignKey(() => Agent)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare agentId: string;

  @AllowNull(false)
  @Column(DataType.JSON)
  declare inheritedSteps: InheritedStep[];

  @AllowNull(false)
  @Default(DataType.NOW)
  @Column(DataType.DATE)
  declare createdAt: Date;

  @BelongsTo(() => Agent)
  declare Agent?: Agent;

  @HasMany(() => Step)
  declare steps?: Step[];
}

export default Task;
