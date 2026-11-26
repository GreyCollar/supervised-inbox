import {
  AllowNull,
  BelongsTo,
  Column,
  DataType,
  Default,
  ForeignKey,
  IsIn,
  Model,
  PrimaryKey,
  Table,
} from "@canmingir/link-express/sequelize";
import Task from "./Task";

export type StepStatus =
  | "IN_PROGRESS"
  | "WAITING_FOR_APPROVAL"
  | "COMPLETED"
  | "FAILED";

export interface StepParameters {
  question?: string;
}

@Table({
  tableName: "Step",
  timestamps: false,
  underscored: true,
})
class Step extends Model {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @ForeignKey(() => Task)
  @AllowNull(false)
  @Column(DataType.UUID)
  declare taskId: string;

  @AllowNull(false)
  @Column(DataType.INTEGER)
  declare position: number;

  @AllowNull(false)
  @Column(DataType.STRING)
  declare action: string;

  @AllowNull(false)
  @Default({})
  @Column(DataType.JSON)
  declare parameters: StepParameters;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare result: string | null;

  @AllowNull(true)
  @Column(DataType.FLOAT)
  declare confidence: number | null;

  @AllowNull(false)
  @Default("IN_PROGRESS")
  @IsIn([["IN_PROGRESS", "WAITING_FOR_APPROVAL", "COMPLETED", "FAILED"]])
  @Column(DataType.STRING)
  declare status: StepStatus;

  @AllowNull(false)
  @Default(0)
  @Column(DataType.INTEGER)
  declare attempts: number;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare error: string | null;

  @AllowNull(true)
  @Column(DataType.TEXT)
  declare comment: string | null;

  @AllowNull(true)
  @Column(DataType.STRING)
  declare decidedBy: string | null;

  @AllowNull(false)
  @Default(DataType.NOW)
  @Column(DataType.DATE)
  declare createdAt: Date;

  @BelongsTo(() => Task)
  declare task?: Task;
}

export default Step;
