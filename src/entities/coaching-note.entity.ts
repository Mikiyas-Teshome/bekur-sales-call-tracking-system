import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import type { User } from "./user.entity";

@Entity({ name: "coaching_notes" })
@Index(["repUserId", "period"])
export class CoachingNote {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "int" }) repUserId: number;

  @ManyToOne("User", { onDelete: "CASCADE" })
  @JoinColumn({ name: "repUserId" })
  repUser: User;

  @Column({ type: "int" }) authorUserId: number;

  @ManyToOne("User", { onDelete: "RESTRICT" })
  @JoinColumn({ name: "authorUserId" })
  authorUser: User;

  @Column({ type: "varchar", length: 16 }) period: string;

  @Column({ type: "varchar" }) title: string;

  @Column({ type: "text" }) body: string;

  @Column({ type: "text", nullable: true }) actionItem: string | null;

  @Column({ type: "timestamptz", nullable: true }) acknowledgedAt: Date | null;

  @CreateDateColumn() createdAt: Date;

  @UpdateDateColumn() updatedAt: Date;
}

Object.defineProperty(CoachingNote, "name", { value: "CoachingNote", configurable: true });

