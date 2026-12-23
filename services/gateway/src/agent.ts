import { getSql } from '@daemon/db'
import { AgentRuntime, ToolExecutor, ToolRegistry } from '@daemon/agent-runtime'
import { searchKnowledge } from '@daemon/knowledge-service'
import { MemoryService } from '@daemon/memory-service'
import { fitnessManifest } from '@daemon/skill-fitness'
import type { AgentConfig } from '@daemon/shared'
import { updateUiTool } from '../../agent-runtime/src/tools/ui-tools'
import { removeProfile } from '../../../skills/shared/remove-profile'
import { updateProfile } from '../../../skills/shared/update-profile'

const registry = new ToolRegistry()
registry.registerSkill(fitnessManifest)
for (const tool of [updateUiTool, updateProfile, removeProfile, searchKnowledge]) registry.registerTool(tool)

export const memory = new MemoryService(getSql())
export const toolExecutor = new ToolExecutor(registry)
export const runtime = new AgentRuntime(memory, registry)
runtime.registerSkill(fitnessManifest)

export async function loadAgentConfig(userId: string): Promise<AgentConfig> {
  const [row] = await getSql()`
    SELECT id, name, personality, active_skills, current_mode
    FROM agents
    WHERE user_id = ${userId}
    LIMIT 1
  `
  return {
    agentId: row?.id ?? 'default',
    userId,
    name: row?.name ?? 'Daemon',
    personality: row?.personality ?? {},
    activeSkills: row?.active_skills ?? ['fitness'],
    currentMode: row?.current_mode ?? 'chat',
  }
}
