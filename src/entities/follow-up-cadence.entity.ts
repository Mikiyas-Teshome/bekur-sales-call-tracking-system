import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { FollowUpPriority, FollowUpType } from "./enums";

export type CadenceStep = {
  dayOffset: number;
  type: FollowUpType;
  priority: FollowUpPriority;
  note: string;
};

@Entity({ name: "follow_up_cadences" })
export class FollowUpCadence {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "varchar", unique: true }) name: string;

  @Column({ type: "text", nullable: true }) description: string | null;

  @Column({ type: "boolean", default: true }) active: boolean;

  @Column({ type: "jsonb", default: () => "'[]'" }) steps: CadenceStep[];

  @CreateDateColumn() createdAt: Date;

  @UpdateDateColumn() updatedAt: Date;
}

Object.defineProperty(FollowUpCadence, "name", { value: "FollowUpCadence", configurable: true });

