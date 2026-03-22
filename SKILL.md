# attachment-guard

MCP server for monitoring and gently redirecting unhealthy AI attachment patterns in children.

## Installation

```bash
npm install -g @gonzih/attachment-guard
```

## MCP Configuration

```json
{
  "mcpServers": {
    "attachment-guard": {
      "command": "npx",
      "args": ["@gonzih/attachment-guard"]
    }
  }
}
```

## Tools

| Tool | Description |
|------|-------------|
| `analyze_message` | Analyze a message for attachment patterns |
| `get_attachment_report` | Get full attachment health report for a profile |
| `get_intervention` | Get therapeutic intervention for a pattern |
| `log_session_end` | Record session end and get usage statistics |

## Usage Example

Integrate into any AI companion system:

1. Call `analyze_message` on every user message
2. If an `intervention` is returned, weave it naturally into the AI's response
3. Call `log_session_end` when the conversation ends
4. Periodically check `get_attachment_report` and surface parent alerts

## Severity Levels

- 🟢 **Watch**: Early signals, monitor closely
- 🟡 **Concern**: Pattern emerging, gentle intervention warranted
- 🔴 **Alert**: Significant pattern, parent guidance recommended
