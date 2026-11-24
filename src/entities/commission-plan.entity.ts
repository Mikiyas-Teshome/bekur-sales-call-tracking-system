import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

export type CommissionTier = {
  minAttainmentPct: number;
  ratePct: number;
};

@Entity({ name: "commission_plans" })
export class CommissionPlan {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "varchar", unique: true }) name: string;

  @Column({ type: "boolean", default: false }) isDefault: boolean;

  @Column({ type: "decimal", precision: 10, scale: 2, default: 0 }) perDemoBonus: string;

  @Column({ type: "jsonb", default: () => "'[]'" }) tiers: CommissionTier[];

  @CreateDateColumn() createdAt: Date;

  @UpdateDateColumn() updatedAt: Date;
}

Object.defineProperty(CommissionPlan, "name", { value: "CommissionPlan", configurable: true });

