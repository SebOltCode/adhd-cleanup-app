import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { User } from "./User";

// Selbstgewählte Belohnung: „Bei 200 XP gönne ich mir einen Kinoabend.“
@Entity()
export class Reward {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  user!: User;

  @Column()
  title!: string;

  @Column({ nullable: true })
  emoji?: string;

  // XP-Stand beim Anlegen und Ziel-XP-Stand: Fortschritt = (XP - startXp) / (targetXp - startXp).
  @Column({ type: "int" })
  startXp!: number;

  @Column({ type: "int" })
  targetXp!: number;

  @Column({ nullable: true })
  redeemedAt?: Date;

  @CreateDateColumn()
  createdAt!: Date;
}
