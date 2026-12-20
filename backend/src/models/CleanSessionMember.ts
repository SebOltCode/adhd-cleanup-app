import {
  Column,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from "typeorm";
import { CleanSession } from "./CleanSession";
import { User } from "./User";

@Entity()
@Index(["session", "user"], { unique: true })
export class CleanSessionMember {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @ManyToOne(() => CleanSession, (session) => session.members, {
    onDelete: "CASCADE",
  })
  session!: CleanSession;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  user!: User;

  @Column()
  joinedAt!: Date;

  // Wird bei jedem Abruf aktualisiert – so sehen andere, wer gerade wirklich dabei ist.
  @Column()
  lastSeenAt!: Date;

  @Column({ type: Date, nullable: true })
  leftAt?: Date | null;
}
