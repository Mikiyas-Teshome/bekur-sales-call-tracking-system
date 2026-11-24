import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { OutreachChannel, TemplateLanguage } from "./enums";

@Entity({ name: "message_templates" })
export class MessageTemplate {
  @PrimaryGeneratedColumn() id: number;

  @Column({ type: "varchar" }) name: string;

  @Column({ type: "enum", enum: OutreachChannel, default: OutreachChannel.WHATSAPP }) channel: OutreachChannel;

  @Column({ type: "enum", enum: TemplateLanguage, default: TemplateLanguage.ENGLISH }) language: TemplateLanguage;

  @Column({ type: "varchar", nullable: true }) subject: string | null;

  @Column({ type: "text" }) body: string;

  @Column({ type: "boolean", default: true }) active: boolean;

  @CreateDateColumn() createdAt: Date;

  @UpdateDateColumn() updatedAt: Date;
}

Object.defineProperty(MessageTemplate, "name", { value: "MessageTemplate", configurable: true });

