import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { Task } from "./Task";
import { User } from "./User";

// Protokoll jedes Abhakens. TaskProgress hält nur den aktuellen Stand je Aufgabe;
// wiederkehrende Aufgaben würden dort die Historie für Statistik und Streak überschreiben.
@Entity()
@Index(["user", "completedAt"])
export class TaskCompletion {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  user!: User;

  // Bleibt beim Löschen eines Raums erhalten, damit Statistik und Streak nicht verloren gehen.
  @ManyToOne(() => Task, { onDelete: "SET NULL", nullable: true })
  task!: Task | null;

  @Column()
  completedAt!: Date;

  @Column({ type: "int", default: 0 })
  reward!: number;

  // Raum-Name zum Zeitpunkt des Abhakens – für Abzeichen wie „Küchen-Held:in“, auch wenn der Raum später entfernt wird.
  @Column({ type: "varchar", nullable: true })
  roomName?: string | null;

  @Column({ default: false })
  focusBonus!: boolean;

  @CreateDateColumn()
  createdAt!: Date;
}
