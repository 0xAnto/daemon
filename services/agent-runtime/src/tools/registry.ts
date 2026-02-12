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

  registerTool(tool: ToolDefinition): void {
    this.tools.set(tool.name, tool)
    const existing = this.skillTools.get(tool.skillId) ?? []
    existing.push(tool.name)
    this.skillTools.set(tool.skillId, existing)
  }

  getTool(name: string): ToolDefinition | undefined {
    return this.tools.get(name)
  }

  /** Get LLM-formatted tool definitions for a set of skills (always includes _system tools) */
  getToolDefsForSkills(skillIds: string[]): LLMToolDef[] {
    const defs: LLMToolDef[] = []
    const allSkillIds = [...new Set([...skillIds, '_system', '_shared'])]
    for (const skillId of allSkillIds) {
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
