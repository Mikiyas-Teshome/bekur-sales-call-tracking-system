import { BeforeInsert, Column, CreateDateColumn, DeleteDateColumn, Entity, Index, JoinColumn, JoinTable, ManyToMany, ManyToOne, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { ClinicType, LeadPriority, LeadSource, LossReason, PipelineStage } from "./enums";
import type { Campaign } from "./campaign.entity";
import type { Project } from "./project.entity";
import type { User } from "./user.entity";
import type { Call } from "./call.entity";
import type { SalesVisit } from "./sales-visit.entity";
import type { ClientAssignment } from "./client-assignment.entity";
import type { FollowUp } from "./follow-up.entity";
import type { Tag } from "./tag.entity";

@Entity({ name: "clients" })
@Index(["phoneNormalized"], { unique: true })
export class Client {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "varchar", unique: true }) code: string;

  @Column({ type: "varchar" }) displayName: string;

  @Column({ type: "varchar" }) phone: string;

  @Column({ type: "varchar" }) phoneNormalized: string;

  @Column({ type: "varchar", nullable: true }) businessName: string | null;

  @Column({ type: "varchar", nullable: true }) email: string | null;

  @Column({ type: "enum", enum: LeadSource, default: LeadSource.CAMPAIGN }) leadSource: LeadSource;

  @Column({ type: "int", nullable: true }) campaignId: number | null;

  @ManyToOne("Campaign", (campaign: Campaign) => campaign.clients, { nullable: true, onDelete: "RESTRICT" })
  @JoinColumn({ name: "campaignId" })
  campaign: Campaign | null;

  @Column({ type: "int", nullable: true }) projectId: number | null;

  @ManyToOne("Project", { nullable: true, onDelete: "RESTRICT" })
  @JoinColumn({ name: "projectId" })
  project: Project | null;

  @Column({ type: "int", nullable: true }) currentAssignedUserId: number | null;

  @ManyToOne("User", { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "currentAssignedUserId" })
  currentAssignedUser: User | null;

  @Column({ type: "date", nullable: true }) firstContactDate: string | null;

  @Column({ type: "enum", enum: PipelineStage, default: PipelineStage.NEW_LEAD }) pipelineStage: PipelineStage;

  @Column({ type: "text", nullable: true }) notes: string | null;

  @Column({ type: "enum", enum: ClinicType, nullable: true }) clinicType: ClinicType | null;

  @Column({ type: "int", nullable: true }) branchCount: number | null;

  @Column({ type: "varchar", nullable: true }) city: string | null;

  @Column({ type: "varchar", nullable: true }) subCity: string | null;

  @Column({ type: "text", nullable: true }) address: string | null;

  @Column({ type: "varchar", nullable: true }) landmark: string | null;

  @Column({ type: "decimal", precision: 10, scale: 7, nullable: true }) latitude: string | null;

  @Column({ type: "decimal", precision: 10, scale: 7, nullable: true }) longitude: string | null;

  @Column({ type: "varchar", nullable: true }) currentSoftware: string | null;

  @Column({ type: "enum", enum: LeadPriority, default: LeadPriority.WARM }) priority: LeadPriority;

  @Column({ type: "decimal", precision: 12, scale: 2, nullable: true }) expectedDealValue: string | null;

  @Column({ type: "decimal", precision: 12, scale: 2, nullable: true }) mrrValue: string | null;

  @Column({ type: "decimal", precision: 12, scale: 2, nullable: true }) setupFee: string | null;

  @Column({ type: "date", nullable: true }) expectedCloseDate: string | null;

  @Column({ type: "enum", enum: LossReason, nullable: true }) lossReason: LossReason | null;

  @Column({ type: "text", nullable: true }) lossNote: string | null;

  @Column({ type: "timestamptz", nullable: true }) firstContactAt: Date | null;

  @ManyToMany("Tag")
  @JoinTable({ name: "client_tags", joinColumn: { name: "clientId", referencedColumnName: "id" }, inverseJoinColumn: { name: "tagId", referencedColumnName: "id" } })
  tags: Tag[];

  @OneToMany("Call", (call: Call) => call.client) calls: Call[];

  @OneToMany("SalesVisit", (visit: SalesVisit) => visit.client) salesVisits: SalesVisit[];

  @OneToMany("FollowUp", (followUp: FollowUp) => followUp.client) followUps: FollowUp[];

  @OneToMany("ClientAssignment", (assignment: ClientAssignment) => assignment.client) assignmentHistory: ClientAssignment[];

  @CreateDateColumn() createdAt: Date;

  @UpdateDateColumn() updatedAt: Date;

  @DeleteDateColumn() deletedAt: Date | null;

  @BeforeInsert()
  normalizePhone() {
    this.phoneNormalized = this.phone.replace(/\D/g, "").replace(/^0/, "251");
  }
}

Object.defineProperty(Client, "name", { value: "Client", configurable: true });
