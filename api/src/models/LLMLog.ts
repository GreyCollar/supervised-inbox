import {
  AllowNull,
  Column,
  DataType,
  Default,
  Model,
  PrimaryKey,
  Table,
} from "@canmingir/link-express/sequelize";

@Table({
  tableName: "LLMLog",
  timestamps: false,
  underscored: true,
})
class LLMLog extends Model {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @AllowNull(false)
  @Column(DataType.STRING)
  declare provider: string;

  @AllowNull(false)
  @Column(DataType.STRING)
  declare model: string;

  @AllowNull(false)
  @Column(DataType.INTEGER)
  declare inputTokens: number;

  @AllowNull(false)
  @Column(DataType.INTEGER)
  declare outputTokens: number;

  @AllowNull(false)
  @Column(DataType.INTEGER)
  declare totalTokens: number;

  @AllowNull(true)
  @Column(DataType.FLOAT)
  declare cost: number | null;

  @AllowNull(false)
  @Column(DataType.INTEGER)
  declare durationMs: number;

  @AllowNull(false)
  @Default("agent")
  @Column(DataType.STRING)
  declare source: string;

  @AllowNull(false)
  @Column(DataType.UUID)
  declare agentId: string;

  @AllowNull(false)
  @Column(DataType.UUID)
  declare taskId: string;

  @AllowNull(false)
  @Column(DataType.UUID)
  declare stepId: string;

  @AllowNull(false)
  @Default(DataType.NOW)
  @Column(DataType.DATE)
  declare createdAt: Date;
}

export default LLMLog;
