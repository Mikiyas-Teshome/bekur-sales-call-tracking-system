import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { TargetCadence } from "./enums";

@Entity({ name: "kpi_target_templates" })
export class KpiTargetTemplate {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "varchar", unique: true }) name: string;

  @Column({ type: "varchar", nullable: true }) roleCode: string | null;

  @Column({ type: "enum", enum: TargetCadence, default: TargetCadence.MONTHLY }) cadence: TargetCadence;

  @Column({ type: "int", default: 0 }) callsTarget: number;

  @Column({ type: "int", default: 0 }) contactsTarget: number;

  @Column({ type: "int", default: 0 }) demosTarget: number;

  @Column({ type: "int", default: 0 }) proposalsTarget: number;

  @Column({ type: "int", default: 0 }) dealsWonTarget: number;

  @Column({ type: "decimal", precision: 12, scale: 2, default: 0 }) revenueTarget: string;

  @Column({ type: "int", default: 85 }) followUpComplianceTarget: number;

  @Column({ type: "int", default: 30 }) speedToLeadTargetMins: number;

  @CreateDateColumn() createdAt: Date;

  @UpdateDateColumn() updatedAt: Date;
}

Object.defineProperty(KpiTargetTemplate, "name", { value: "KpiTargetTemplate", configurable: true });

