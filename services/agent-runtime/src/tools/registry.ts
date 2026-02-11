import type { ToolDefinition, SkillManifest, LLMToolDef } from '@daemon/shared'

export class ToolRegistry {
  private tools = new Map<string, ToolDefinition>()
  private skillTools = new Map<string, string[]>() // skillId -> tool names

  registerSkill(manifest: SkillManifest): void {
    const toolNames: string[] = []
    for (const tool of manifest.tools) {
      this.tools.set(tool.name, tool)
      toolNames.push(tool.name)
    }
    this.skillTools.set(manifest.id, toolNames)
  }

  getTool(name: string): ToolDefinition | undefined {
    return this.tools.get(name)
  }

  /** Get LLM-formatted tool definitions for a set of skills */
  getToolDefsForSkills(skillIds: string[]): LLMToolDef[] {
    const defs: LLMToolDef[] = []
    for (const skillId of skillIds) {
      const names = this.skillTools.get(skillId) ?? []
      for (const name of names) {
        const tool = this.tools.get(name)
        if (tool) {
          defs.push({
            name: tool.name,
            description: tool.description,
            input_schema: tool.parameters,
          })
        }
      }
    }
    return defs
  }
}
