import { Column, CreateDateColumn, DeleteDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { FollowUpPriority, FollowUpStatus, FollowUpType } from "./enums";
import type { Client } from "./client.entity";
import type { User } from "./user.entity";
import type { Call } from "./call.entity";
import type { SalesVisit } from "./sales-visit.entity";

@Entity({ name: "follow_ups" })
@Index("IDX_follow_ups_assignee_status_due", ["assignedToUserId", "status", "dueDate"])
@Index("IDX_follow_ups_client_status_due_at", ["clientId", "status", "dueAt"])
@Index("IDX_follow_ups_status_due_at", ["status", "dueAt"])
export class FollowUp {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "int" }) clientId: number;

  @ManyToOne("Client", (client: Client) => client.followUps, { onDelete: "CASCADE" })
  @JoinColumn({ name: "clientId" })
  client: Client;

  @Column({ type: "int" }) assignedToUserId: number;

  @ManyToOne("User", { onDelete: "RESTRICT" })
  @JoinColumn({ name: "assignedToUserId" })
  assignedToUser: User;

  @Column({ type: "int" }) createdByUserId: number;

  @ManyToOne("User", { onDelete: "RESTRICT" })
  @JoinColumn({ name: "createdByUserId" })
  createdByUser: User;

  @Column({ type: "int", nullable: true }) sourceCallId: number | null;

  @ManyToOne("Call", { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "sourceCallId" })
  sourceCall: Call | null;

  @Column({ type: "int", nullable: true }) completedByCallId: number | null;

  @ManyToOne("Call", { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "completedByCallId" })
  completedByCall: Call | null;

  @Column({ type: "int", nullable: true }) sourceVisitId: number | null;

  @ManyToOne("SalesVisit", { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "sourceVisitId" })
  sourceVisit: SalesVisit | null;

  @Column({ type: "int", nullable: true }) completedByVisitId: number | null;

  @ManyToOne("SalesVisit", { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "completedByVisitId" })
  completedByVisit: SalesVisit | null;

  @Column({ type: "enum", enum: FollowUpType, default: FollowUpType.CALL }) type: FollowUpType;

  @Column({ type: "enum", enum: FollowUpPriority, default: FollowUpPriority.NORMAL }) priority: FollowUpPriority;

  @Column({ type: "enum", enum: FollowUpStatus, default: FollowUpStatus.PENDING }) status: FollowUpStatus;

  @Column({ type: "date" }) dueDate: string;

  @Column({ type: "time", nullable: true }) dueTime: string | null;

  @Column({ type: "timestamptz" }) dueAt: Date;

  @Column({ type: "date" }) originalDueDate: string;

  @Column({ type: "text", nullable: true }) note: string | null;

  @Column({ type: "text", nullable: true }) completionNote: string | null;

  @Column({ type: "int", default: 0 }) snoozeCount: number;

  @Column({ type: "timestamptz", nullable: true }) completedAt: Date | null;

  @Column({ type: "int", nullable: true }) completedByUserId: number | null;

  @ManyToOne("User", { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "completedByUserId" })
  completedByUser: User | null;

  @Column({ type: "timestamptz", nullable: true }) reminderSentAt: Date | null;

  @Column({ type: "timestamptz", nullable: true }) escalatedAt: Date | null;

  @CreateDateColumn() createdAt: Date;

  @UpdateDateColumn() updatedAt: Date;

  @DeleteDateColumn() deletedAt: Date | null;
}

Object.defineProperty(FollowUp, "name", { value: "FollowUp", configurable: true });

