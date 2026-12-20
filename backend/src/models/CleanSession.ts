import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from "typeorm";
import { User } from "./User";
import { CleanSessionMember } from "./CleanSessionMember";

// „Gemeinsam aufräumen“ (Body Doubling): eine zeitlich begrenzte Runde, beitreten per Code.
@Entity()
export class CleanSession {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ unique: true })
  code!: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  host!: User;

  @CreateDateColumn()
  createdAt!: Date;

  @Column()
  endsAt!: Date;

  @Column({ type: Date, nullable: true })
  endedAt?: Date | null;

  @OneToMany(() => CleanSessionMember, (member) => member.session)
  members!: CleanSessionMember[];
}
