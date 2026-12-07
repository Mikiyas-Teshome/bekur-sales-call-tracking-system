import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity({ name: "workspace_settings" })
export class WorkspaceSettings {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "varchar", default: "ETB" }) currency: string;

  @Column({ type: "varchar", default: "Africa/Addis_Ababa" }) timezone: string;

  @Column({ type: "jsonb", default: () => "'[1,2,3,4,5,6]'" }) workingDays: number[];

  @Column({ type: "varchar", default: "08:30" }) workStartTime: string;

  @Column({ type: "varchar", default: "17:30" }) workEndTime: string;

  @Column({ type: "int", default: 30 }) speedToLeadSlaMins: number;

  @Column({ type: "int", default: 14 }) staleLeadDays: number;

  @Column({ type: "int", default: 3 }) overdueEscalationDays: number;

  @Column({ type: "int", default: 3 }) snoozeEscalationThreshold: number;

  @Column({ type: "boolean", default: false }) requireGpsOnVisit: boolean;

  @Column({ type: "jsonb", default: () => "'{\"Qualified\":25,\"Demo Scheduled\":40,\"Demo Completed\":55,\"Proposal Sent\":70,\"Negotiation\":85}'" })
  stageProbabilities: Record<string, number>;

  @CreateDateColumn() createdAt: Date;

  @UpdateDateColumn() updatedAt: Date;
}

Object.defineProperty(WorkspaceSettings, "name", { value: "WorkspaceSettings", configurable: true });

