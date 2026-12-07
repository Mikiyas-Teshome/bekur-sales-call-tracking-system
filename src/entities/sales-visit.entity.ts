import { Column, CreateDateColumn, DeleteDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { PipelineStage, VisitOutcome, VisitType } from "./enums";
import type { Client } from "./client.entity";
import type { Campaign } from "./campaign.entity";
import type { Project } from "./project.entity";
import type { User } from "./user.entity";

@Entity({ name: "sales_visits" })
@Index("IDX_sales_visits_client_visited_at", ["clientId", "visitedAt"])
@Index("IDX_sales_visits_user_visited_at", ["visitedByUserId", "visitedAt"])
export class SalesVisit {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "int" }) clientId: number;

  @ManyToOne("Client", (client: Client) => client.salesVisits, { onDelete: "CASCADE" })
  @JoinColumn({ name: "clientId" })
  client: Client;

  @Column({ type: "int" }) visitedByUserId: number;

  @ManyToOne("User", (user: User) => user.salesVisits, { onDelete: "RESTRICT" })
  @JoinColumn({ name: "visitedByUserId" })
  visitedByUser: User;

  @Column({ type: "int", nullable: true }) campaignId: number | null;

  @ManyToOne("Campaign", { nullable: true, onDelete: "RESTRICT" })
  @JoinColumn({ name: "campaignId" })
  campaign: Campaign | null;

  @Column({ type: "int", nullable: true }) projectId: number | null;

  @ManyToOne("Project", { nullable: true, onDelete: "RESTRICT" })
  @JoinColumn({ name: "projectId" })
  project: Project | null;

  @Column({ type: "enum", enum: VisitType, default: VisitType.COLD_WALK_IN }) visitType: VisitType;

  @Column({ type: "timestamptz" }) visitedAt: Date;

  @Column({ type: "enum", enum: VisitOutcome }) outcome: VisitOutcome;

  @Column({ type: "text", nullable: true }) outcomeNote: string | null;

  @Column({ type: "enum", enum: PipelineStage }) pipelineStageAfter: PipelineStage;

  @Column({ type: "decimal", precision: 12, scale: 2, nullable: true }) dealValue: string | null;

  @Column({ type: "varchar", nullable: true }) contactPersonMet: string | null;

  @Column({ type: "boolean", default: false }) decisionMakerMet: boolean;

  @Column({ type: "varchar", nullable: true }) competitorObserved: string | null;

  @Column({ type: "varchar", nullable: true }) materialsLeft: string | null;

  @Column({ type: "varchar", nullable: true }) locationAddress: string | null;

  @Column({ type: "decimal", precision: 10, scale: 7, nullable: true }) checkInLat: string | null;

  @Column({ type: "decimal", precision: 10, scale: 7, nullable: true }) checkInLng: string | null;

  @Column({ type: "int", nullable: true }) checkInAccuracyMeters: number | null;

  @Column({ type: "int", nullable: true }) durationMinutes: number | null;

  @Column({ type: "date", nullable: true }) nextFollowUpDate: string | null;

  @Column({ type: "timestamptz", nullable: true }) editedAt: Date | null;

  @Column({ type: "int", nullable: true }) editedByUserId: number | null;

  @CreateDateColumn() createdAt: Date;

  @UpdateDateColumn() updatedAt: Date;

  @DeleteDateColumn() deletedAt: Date | null;
}

Object.defineProperty(SalesVisit, "name", { value: "SalesVisit", configurable: true });
