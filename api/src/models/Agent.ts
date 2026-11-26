import {
  AllowNull,
  Column,
  DataType,
  Default,
  HasMany,
  Model,
  PrimaryKey,
  Table,
} from "@canmingir/link-express/sequelize";
import Task from "./Task";

@Table({
  tableName: "Agent",
  timestamps: false,
  underscored: true,
})
class Agent extends Model {
  @PrimaryKey
  @Default(DataType.UUIDV4)
  @Column(DataType.UUID)
  declare id: string;

  @AllowNull(false)
  @Column(DataType.STRING)
  declare name: string;

  @AllowNull(false)
  @Default("")
  @Column(DataType.TEXT)
  declare description: string;

  @AllowNull(false)
  @Default(":fluent-emoji:robot:")
  @Column(DataType.STRING)
  declare icon: string;

  @AllowNull(false)
  @Column(DataType.UUID)
  declare teamId: string;

  @AllowNull(false)
  @Default(DataType.NOW)
  @Column(DataType.DATE)
  declare createdAt: Date;

  @HasMany(() => Task)
  declare tasks?: Task[];
}

export default Agent;
