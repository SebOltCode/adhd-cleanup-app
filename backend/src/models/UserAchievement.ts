import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { User } from "./User";

// Freigeschaltetes Abzeichen; die Definitionen stehen in services/achievementService.ts.
@Entity()
@Index(["user", "key"], { unique: true })
export class UserAchievement {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  user!: User;

  @Column()
  key!: string;

  @CreateDateColumn()
  unlockedAt!: Date;
}
