import { Command } from "commander";
import "./config.js";
import { apiGet, apiPost, apiPut, apiPatch, stripHtml } from "./api.js";

const program = new Command();

program
  .name("helpscout-cli")
  .description("CLI for Help Scout customer support")
  .version("1.0.0");

// --- mailboxes ---
program
  .command("mailboxes")
  .description("List mailboxes")
  .action(async () => {
    try {
      const data = await apiGet("/mailboxes");
      const mailboxes = (data._embedded?.mailboxes || []).map((m: any) => ({
        id: m.id,
        name: m.name,
        email: m.email,
      }));
      console.log(JSON.stringify({ ok: true, data: mailboxes }));
    } catch (e: any) {
      console.error(JSON.stringify({ ok: false, error: e.message }));
      process.exit(1);
    }
  });

// --- conversations ---
const conversations = program
  .command("conversations")
  .description("Manage conversations");

conversations
  .command("list")
  .description("List conversations")
  .option("--status <status>", "Filter by status: active, pending, closed, all", "active")
  .option("--mailbox <id>", "Filter by mailbox ID")
  .option("--assigned <id>", "Filter by assignee user ID")
  .option("--tag <tag>", "Filter by tag")
  .option("--query <text>", "Search conversations")
  .option("--limit <n>", "Max results", "25")
  .option("--page <n>", "Page number", "1")
  .action(async (opts) => {
    try {
      let data: any;

      if (opts.query) {
        // Use search endpoint
        const params: Record<string, string> = {
          query: `"${opts.query}"`,
          page: opts.page,
          pageSize: opts.limit,
        };
        if (opts.status && opts.status !== "all") {
          params.query = `(status:"${opts.status}" AND "${opts.query}")`;
        }
        data = await apiGet("/search/conversations", params);
      } else {
        const params: Record<string, string> = {
          page: opts.page,
          pageSize: opts.limit,
        };
        if (opts.status && opts.status !== "all") params.status = opts.status;
        if (opts.mailbox) params.mailbox = opts.mailbox;
        if (opts.assigned) params.assigned = opts.assigned;
        if (opts.tag) params.tag = opts.tag;
        data = await apiGet("/conversations", params);
      }

      const convos = (data._embedded?.conversations || []).map((c: any) => ({
        id: c.id,
        number: c.number,
        subject: c.subject,
        status: c.status,
        state: c.state,
        createdAt: c.createdAt,
        customerEmail: c.primaryCustomer?.email || c.customer?.email || null,
        customerName: c.primaryCustomer
          ? `${c.primaryCustomer.first || ""} ${c.primaryCustomer.last || ""}`.trim()
          : null,
        assignee: c.assignee
          ? `${c.assignee.first || ""} ${c.assignee.last || ""}`.trim()
          : null,
        threadCount: c.threads,
        preview: c.preview ? stripHtml(c.preview) : null,
        mailboxId: c.mailboxId,
      }));

      const page = data.page || {};
      console.log(
        JSON.stringify({
          ok: true,
          data: convos,
          pagination: {
            page: page.number,
            totalPages: page.totalPages,
            totalElements: page.totalElements,
          },
        })
      );
    } catch (e: any) {
      console.error(JSON.stringify({ ok: false, error: e.message }));
      process.exit(1);
    }
  });

conversations
  .command("get <id>")
  .description("Get conversation with threads")
  .option("--raw", "Include raw HTML in thread bodies")
  .action(async (id, opts) => {
    try {
      const [convo, threadsData] = await Promise.all([
        apiGet(`/conversations/${id}`),
        apiGet(`/conversations/${id}/threads`),
      ]);

      const threads = (threadsData._embedded?.threads || []).map((t: any) => ({
        id: t.id,
        type: t.type,
        status: t.status,
        body: opts.raw ? t.body : t.body ? stripHtml(t.body) : null,
        createdBy: t.createdBy
          ? {
              email: t.createdBy.email,
              name: `${t.createdBy.first || ""} ${t.createdBy.last || ""}`.trim(),
              type: t.createdBy.type,
            }
          : null,
        createdAt: t.createdAt,
        assignedTo: t.assignedTo
          ? `${t.assignedTo.first || ""} ${t.assignedTo.last || ""}`.trim()
          : undefined,
      }));

      const result = {
        id: convo.id,
        number: convo.number,
        subject: convo.subject,
        status: convo.status,
        state: convo.state,
        createdAt: convo.createdAt,
        closedAt: convo.closedAt,
        customer: convo.primaryCustomer
          ? {
              email: convo.primaryCustomer.email,
              name: `${convo.primaryCustomer.first || ""} ${convo.primaryCustomer.last || ""}`.trim(),
            }
          : null,
        assignee: convo.assignee
          ? `${convo.assignee.first || ""} ${convo.assignee.last || ""}`.trim()
          : null,
        mailboxId: convo.mailboxId,
        tags: (convo.tags || []).map((t: any) => t.tag || t),
        customFields: convo.customFields || [],
        threads,
      };

      console.log(JSON.stringify({ ok: true, data: result }));
    } catch (e: any) {
      console.error(JSON.stringify({ ok: false, error: e.message }));
      process.exit(1);
    }
  });

conversations
  .command("reply <id>")
  .description("Reply to a conversation")
  .option("--text <text>", "Reply text (plain text, will be wrapped in <p> tags)")
  .option("--html <html>", "Reply HTML body")
  .option("--status <status>", "Set status: active, pending, closed")
  .option("--draft", "Save as draft instead of sending")
  .action(async (id, opts) => {
    try {
      if (!opts.text && !opts.html) {
        throw new Error("Either --text or --html is required");
      }
      const body: any = {
        type: opts.draft ? "draft" : "reply",
        text: opts.html || opts.text.split("\n").map((l: string) => `<p>${l}</p>`).join(""),
      };
      if (opts.status) body.status = opts.status;

      await apiPost(`/conversations/${id}/reply`, body);
      console.log(JSON.stringify({ ok: true, data: { replied: true, conversationId: id } }));
    } catch (e: any) {
      console.error(JSON.stringify({ ok: false, error: e.message }));
      process.exit(1);
    }
  });

conversations
  .command("note <id>")
  .description("Add an internal note to a conversation")
  .requiredOption("--text <text>", "Note text")
  .action(async (id, opts) => {
    try {
      await apiPost(`/conversations/${id}/notes`, {
        type: "note",
        text: opts.text.split("\n").map((l: string) => `<p>${l}</p>`).join(""),
      });
      console.log(JSON.stringify({ ok: true, data: { noted: true, conversationId: id } }));
    } catch (e: any) {
      console.error(JSON.stringify({ ok: false, error: e.message }));
      process.exit(1);
    }
  });

conversations
  .command("close <id>")
  .description("Close a conversation")
  .action(async (id) => {
    try {
      await apiPatch(`/conversations/${id}`, { op: "replace", path: "/status", value: "closed" });
      console.log(JSON.stringify({ ok: true, data: { closed: true, conversationId: id } }));
    } catch (e: any) {
      console.error(JSON.stringify({ ok: false, error: e.message }));
      process.exit(1);
    }
  });

conversations
  .command("assign <id>")
  .description("Assign a conversation to a user")
  .requiredOption("--to <userId>", "User ID to assign to")
  .action(async (id, opts) => {
    try {
      await apiPut(`/conversations/${id}/fields`, {
        assignTo: parseInt(opts.to),
      });
      console.log(JSON.stringify({ ok: true, data: { assigned: true, conversationId: id, userId: opts.to } }));
    } catch (e: any) {
      console.error(JSON.stringify({ ok: false, error: e.message }));
      process.exit(1);
    }
  });

conversations
  .command("tag <id>")
  .description("Set tags on a conversation")
  .requiredOption("--add <tags>", "Comma-separated tags to add")
  .action(async (id, opts) => {
    try {
      // Get current tags first
      const convo = await apiGet(`/conversations/${id}`);
      const existingTags = (convo.tags || []).map((t: any) => t.tag || t);
      const newTags = opts.add.split(",").map((t: string) => t.trim());
      const allTags = [...new Set([...existingTags, ...newTags])];

      await apiPut(`/conversations/${id}/tags`, { tags: allTags });
      console.log(JSON.stringify({ ok: true, data: { tagged: true, conversationId: id, tags: allTags } }));
    } catch (e: any) {
      console.error(JSON.stringify({ ok: false, error: e.message }));
      process.exit(1);
    }
  });

conversations
  .command("create")
  .description("Create a new conversation")
  .requiredOption("--to <email>", "Customer email")
  .requiredOption("--subject <subject>", "Subject line")
  .option("--text <text>", "Body text")
  .option("--html <html>", "Body HTML")
  .option("--mailbox <id>", "Mailbox ID")
  .action(async (opts) => {
    try {
      if (!opts.text && !opts.html) {
        throw new Error("Either --text or --html is required");
      }
      const body: any = {
        subject: opts.subject,
        customer: { email: opts.to },
        type: "email",
        mailboxId: opts.mailbox ? parseInt(opts.mailbox) : undefined,
        threads: [
          {
            type: "reply",
            customer: { email: opts.to },
            text: opts.html || opts.text.split("\n").map((l: string) => `<p>${l}</p>`).join(""),
          },
        ],
      };
      await apiPost("/conversations", body);
      console.log(JSON.stringify({ ok: true, data: { created: true } }));
    } catch (e: any) {
      console.error(JSON.stringify({ ok: false, error: e.message }));
      process.exit(1);
    }
  });

// --- customers ---
const customers = program
  .command("customers")
  .description("Manage customers");

customers
  .command("search <query>")
  .description("Search customers by email or name")
  .action(async (query) => {
    try {
      // Determine if it looks like an email
      const field = query.includes("@") ? "email" : "query";
      const params: Record<string, string> = {};
      if (field === "email") {
        params.query = `(email:"${query}")`;
      } else {
        params.query = `"${query}"`;
      }
      params.pageSize = "10";

      const data = await apiGet("/search/customers", params);
      const results = (data._embedded?.customers || []).map((c: any) => ({
        id: c.id,
        firstName: c.firstName,
        lastName: c.lastName,
        email: c.email,
        emails: c._embedded?.emails?.map((e: any) => e.value) || [],
        conversationCount: c.conversationCount,
      }));
      console.log(JSON.stringify({ ok: true, data: results }));
    } catch (e: any) {
      console.error(JSON.stringify({ ok: false, error: e.message }));
      process.exit(1);
    }
  });

// --- users ---
program
  .command("users")
  .description("List users in the account")
  .action(async () => {
    try {
      const data = await apiGet("/users");
      const users = (data._embedded?.users || []).map((u: any) => ({
        id: u.id,
        firstName: u.firstName,
        lastName: u.lastName,
        email: u.email,
        role: u.role,
        type: u.type,
      }));
      console.log(JSON.stringify({ ok: true, data: users }));
    } catch (e: any) {
      console.error(JSON.stringify({ ok: false, error: e.message }));
      process.exit(1);
    }
  });

program.parseAsync().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err.message }));
  process.exit(1);
});
