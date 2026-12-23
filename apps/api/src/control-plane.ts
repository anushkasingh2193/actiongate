import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Policy } from "./types.js";

export type ProviderStatus = "needs_configuration" | "connected" | "error" | "disabled";
export type WorkspaceRole = "admin" | "reviewer" | "developer" | "auditor";

export interface ApiKeyRecord {
  id: string; name: string; prefix: string; hash: string; scopes: string[];
  expiresAt: string; createdAt: string; lastUsedAt?: string; revokedAt?: string;
}

export interface Connector {
  provider: string; name: string; category: string; status: ProviderStatus;
  permissions: string[]; availablePermissions: string[]; lastTestedAt?: string; lastError?: string;
  requires: string[];
  endpoint?: string;
}

export interface NotificationChannel {
  type: string; name: string; status: ProviderStatus; interactive: boolean; requires: string[]; lastTestedAt?: string; lastError?: string;
}

export interface PolicyTemplate {
  key: string; name: string; description: string; policy: Partial<Policy> & { shadowMode?: boolean; readOnly?: boolean; requireAllApprovals?: boolean };
}

const connector = (provider:string,name:string,category:string,availablePermissions:string[],requires:string[]):Connector => ({
  provider,name,category,status:"needs_configuration",permissions:[],availablePermissions,requires,
});

export class ControlPlane {
  workspace = { id: randomUUID(), name: "My ActionGate Workspace", mode: "enforce" as "shadow"|"enforce" };
  workspaces = [this.workspace];
  members = [{ id: "demo-user", name: "Demo Operator", email: "demo@actiongate.local", role: "admin" as WorkspaceRole, status: "active" as "active"|"pending" }];
  apiKeys = new Map<string, ApiKeyRecord>();
  connectors: Connector[] = [
    connector("gmail","Gmail","Email",["email.read","email.send","attachments.read"],["GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET"]),
    connector("outlook","Outlook","Email",["email.read","email.send","calendar.read"],["MICROSOFT_CLIENT_ID","MICROSOFT_CLIENT_SECRET"]),
    connector("slack","Slack","Messaging",["messages.read","messages.send","channels.read"],["SLACK_CLIENT_ID","SLACK_CLIENT_SECRET"]),
    connector("teams","Microsoft Teams","Messaging",["messages.read","messages.send"],["MICROSOFT_CLIENT_ID","MICROSOFT_CLIENT_SECRET"]),
    connector("stripe","Stripe","Payments",["payments.read","payments.create","refunds.create"],["STRIPE_SECRET_KEY"]),
    connector("razorpay","Razorpay","Payments",["payments.read","payments.create","refunds.create"],["RAZORPAY_KEY_ID","RAZORPAY_KEY_SECRET"]),
    connector("google-drive","Google Drive","Files",["files.read","files.write","files.share"],["GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET"]),
    connector("dropbox","Dropbox","Files",["files.read","files.write","files.share"],["DROPBOX_APP_KEY","DROPBOX_APP_SECRET"]),
    connector("postgres","PostgreSQL / Supabase","Database",["database.read","database.write","schema.read"],["DATABASE_URL"]),
    connector("github","GitHub","Developer",["repos.read","issues.write","pull_requests.write"],["GITHUB_APP_ID","GITHUB_PRIVATE_KEY"]),
    connector("custom-rest","Custom REST API","Custom",["http.get","http.post","http.put","http.delete"],["baseUrl"]),
  ];
  channels: NotificationChannel[] = [
    {type:"slack",name:"Slack",status:"needs_configuration",interactive:true,requires:["ACTIONGATE_APPROVAL_WEBHOOK_URL"]},
    {type:"telegram",name:"Telegram",status:"needs_configuration",interactive:true,requires:["TELEGRAM_BOT_TOKEN","TELEGRAM_CHAT_ID"]},
    {type:"whatsapp",name:"WhatsApp",status:"needs_configuration",interactive:true,requires:["WHATSAPP_ACCESS_TOKEN","WHATSAPP_PHONE_NUMBER_ID"]},
    {type:"email",name:"Email",status:"needs_configuration",interactive:false,requires:["RESEND_API_KEY","ACTIONGATE_REVIEWER_EMAIL"]},
    {type:"webpush",name:"Web Push",status:"needs_configuration",interactive:true,requires:["VAPID_PUBLIC_KEY","VAPID_PRIVATE_KEY"]},
  ];
  templates: PolicyTemplate[] = [
    {key:"finance-safe",name:"Safe Finance Agent",description:"Strict payment limits and approvals for every transfer.",policy:{maxSingleSpend:2000,maxSessionSpend:5000,maxEmailsPerMin:2,shadowMode:false}},
    {key:"support",name:"Customer Support Agent",description:"Faster email replies with protected files and domains.",policy:{maxSingleSpend:1,maxSessionSpend:1,maxEmailsPerMin:10,shadowMode:false}},
    {key:"research-readonly",name:"Read-only Research Agent",description:"No external writes, emails, or payments.",policy:{maxSingleSpend:1,maxSessionSpend:1,maxEmailsPerMin:1,readOnly:true,shadowMode:false}},
    {key:"email-assistant",name:"Email Assistant",description:"Conservative outbound email controls.",policy:{maxSingleSpend:1,maxSessionSpend:1,maxEmailsPerMin:3,shadowMode:false}},
    {key:"developer",name:"Developer Agent",description:"Protects secrets and production writes while observing first.",policy:{maxSingleSpend:1,maxSessionSpend:1,maxEmailsPerMin:2,shadowMode:true}},
    {key:"maximum",name:"Maximum Security",description:"Every external action requires a human review.",policy:{maxSingleSpend:1,maxSessionSpend:1,maxEmailsPerMin:1,requireAllApprovals:true,shadowMode:false}},
  ];
  approvalStats = { pending: 0, medianResponseSeconds: 0, notificationsSent: 0 };

  snapshot() {
    return {
      workspace: this.workspace, workspaces: this.workspaces, members: this.members,
      apiKeys: [...this.apiKeys.values()].map(({hash,...item})=>item),
      connectors: this.connectors, channels: this.channels, templates: this.templates,
      readiness: {
        oauth: Boolean(process.env.ACTIONGATE_OAUTH_ISSUER), scopedKeys: true, requestSigning: true, rateLimits: true,
        redis: Boolean(process.env.UPSTASH_REDIS_REST_URL), kms: Boolean(process.env.ACTIONGATE_ED25519_PRIVATE_KEY),
        sso: Boolean(process.env.SUPABASE_SSO_ENABLED), siem: Boolean(process.env.ACTIONGATE_SIEM_WEBHOOK_URL),
      },
    };
  }

  createApiKey(name:string, scopes:string[], ttlDays:number) {
    const secret = `ag_live_${randomBytes(24).toString("base64url")}`;
    const record: ApiKeyRecord = {
      id: randomUUID(), name, prefix: secret.slice(0,12), hash: createHash("sha256").update(secret).digest("hex"), scopes,
      expiresAt: new Date(Date.now()+ttlDays*86_400_000).toISOString(), createdAt: new Date().toISOString(),
    };
    this.apiKeys.set(record.id,record);
    return { ...record, hash: undefined, secret };
  }

  verifyApiKey(secret:string, requiredScope?:string) {
    const hash=createHash("sha256").update(secret).digest("hex");
    const record=[...this.apiKeys.values()].find(item=>item.hash===hash && !item.revokedAt && new Date(item.expiresAt).getTime()>Date.now());
    if(!record || (requiredScope && !record.scopes.includes(requiredScope))) return undefined;
    record.lastUsedAt=new Date().toISOString(); return record;
  }

  revokeApiKey(id:string) { const key=this.apiKeys.get(id); if(!key) throw new Error("API key not found"); key.revokedAt=new Date().toISOString(); return key; }

  configureConnector(provider:string, permissions:string[], configured:boolean) {
    const item=this.connectors.find(value=>value.provider===provider); if(!item) throw new Error("Connector not found");
    item.permissions=permissions.filter(value=>item.availablePermissions.includes(value));
    item.status=configured?"connected":"needs_configuration"; item.lastTestedAt=new Date().toISOString(); item.lastError=configured?undefined:`Missing ${item.requires.join(", ")}`;
    return item;
  }

  configureChannel(type:string, configured:boolean) {
    const item=this.channels.find(value=>value.type===type); if(!item) throw new Error("Notification channel not found");
    item.status=configured?"connected":"needs_configuration"; item.lastTestedAt=new Date().toISOString(); item.lastError=configured?undefined:`Missing ${item.requires.join(", ")}`; return item;
  }

  inviteMember(email:string, role:WorkspaceRole) {
    const member={id:randomUUID(),name:email.split("@")[0]||"Invited member",email,role,status:"pending" as const}; this.members.push(member); return member;
  }

  updateMember(id:string, role:WorkspaceRole) { const member=this.members.find(value=>value.id===id); if(!member) throw new Error("Workspace member not found"); member.role=role; return member; }

  async notifyApproval(preview:string, requestId:string) {
    this.approvalStats.pending++;
    const url=process.env.ACTIONGATE_APPROVAL_WEBHOOK_URL; if(!url) return {delivered:false,reason:"No approval webhook configured"};
    const response=await fetch(url,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({text:`ActionGate approval required: ${preview}`,requestId,approveUrl:`${process.env.ACTIONGATE_WEB_URL??""}/sandbox?request=${requestId}`})});
    if(!response.ok) throw new Error(`Approval webhook returned ${response.status}`); this.approvalStats.notificationsSent++; return {delivered:true};
  }
}

export const controlPlane = new ControlPlane();
