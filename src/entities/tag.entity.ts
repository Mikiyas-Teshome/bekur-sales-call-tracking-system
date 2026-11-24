import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity({ name: "tags" })
export class Tag {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "varchar", unique: true }) name: string;

  @Column({ type: "varchar", default: "primary" }) tone: string;

  @CreateDateColumn() createdAt: Date;
}

Object.defineProperty(Tag, "name", { value: "Tag", configurable: true });

