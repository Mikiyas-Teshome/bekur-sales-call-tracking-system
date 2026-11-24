import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { ActivityType } from "./enums";
import type { Client } from "./client.entity";
import type { User } from "./user.entity";

@Entity({ name: "lead_activities" })
@Index(["clientId", "createdAt"])
export class LeadActivity {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "int" }) clientId: number;

  @ManyToOne("Client", { onDelete: "CASCADE" })
  @JoinColumn({ name: "clientId" })
  client: Client;

  @Column({ type: "int" }) authorUserId: number;

  @ManyToOne("User", { onDelete: "RESTRICT" })
  @JoinColumn({ name: "authorUserId" })
  authorUser: User;

  @Column({ type: "enum", enum: ActivityType, default: ActivityType.NOTE }) type: ActivityType;

  @Column({ type: "text" }) body: string;

  @Column({ type: "boolean", default: false }) pinned: boolean;

  @Column({ type: "jsonb", nullable: true }) metadata: Record<string, unknown> | null;

  @CreateDateColumn() createdAt: Date;
}

Object.defineProperty(LeadActivity, "name", { value: "LeadActivity", configurable: true });

