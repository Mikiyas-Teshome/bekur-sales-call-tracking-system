import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { RoutingStrategy } from "./enums";
import type { Campaign } from "./campaign.entity";
import type { Project } from "./project.entity";

@Entity({ name: "routing_rules" })
export class RoutingRule {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "varchar" }) name: string;

  @Column({ type: "int", nullable: true }) projectId: number | null;

  @ManyToOne("Project", { nullable: true, onDelete: "CASCADE" })
  @JoinColumn({ name: "projectId" })
  project: Project | null;

  @Column({ type: "int", nullable: true }) campaignId: number | null;

  @ManyToOne("Campaign", { nullable: true, onDelete: "CASCADE" })
  @JoinColumn({ name: "campaignId" })
  campaign: Campaign | null;

  @Column({ type: "enum", enum: RoutingStrategy, default: RoutingStrategy.ROUND_ROBIN }) strategy: RoutingStrategy;

  @Column({ type: "jsonb", default: () => "'[]'" }) assigneeUserIds: number[];

  @Column({ type: "int", default: 0 }) lastAssignedIndex: number;

  @Column({ type: "boolean", default: true }) autoCreateFirstFollowUp: boolean;

  @Column({ type: "boolean", default: true }) active: boolean;

  @CreateDateColumn() createdAt: Date;

  @UpdateDateColumn() updatedAt: Date;
}

Object.defineProperty(RoutingRule, "name", { value: "RoutingRule", configurable: true });

