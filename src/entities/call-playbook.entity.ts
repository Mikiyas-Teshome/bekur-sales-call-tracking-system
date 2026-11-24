import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity({ name: "call_playbooks" })
export class CallPlaybook {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "varchar" }) title: string;

  @Column({ type: "varchar", default: "Objection" }) category: string;

  @Column({ type: "text" }) script: string;

  @Column({ type: "boolean", default: true }) active: boolean;

  @CreateDateColumn() createdAt: Date;

  @UpdateDateColumn() updatedAt: Date;
}

Object.defineProperty(CallPlaybook, "name", { value: "CallPlaybook", configurable: true });

