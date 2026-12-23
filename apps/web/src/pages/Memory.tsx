import { useState, type ReactNode } from 'react'
import { Pencil, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDelete } from '@/components/confirm-delete'
import { EditDialog } from '@/components/edit-dialog'
import { ErrorState, LoadingState, Page } from '@/components/page'
import { AskButton } from '@/components/coach/ask'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { api } from '@/lib/api'
import { capitalize, formatDateTime } from '@/lib/format'
import { refresh, useQuery } from '@/lib/use-query'
import type { ProfileFact } from '@/types'

export default function Memory() {
  const [search, setSearch] = useState('')
  const matches = (...texts: string[]) => texts.join(' ').toLowerCase().includes(search.trim().toLowerCase())

  return (
    <Page title="Memory">
      <p className="text-muted-foreground">
        The coach uses this information in each reply. Correct or delete what is not true.
      </p>
      <Tabs defaultValue="facts" className="gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <TabsList>
            <TabsTrigger value="facts">About you</TabsTrigger>
            <TabsTrigger value="episodes">Past conversations</TabsTrigger>
          </TabsList>
          <InputGroup className="sm:max-w-64">
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              aria-label="Search memory"
              placeholder="Search memory"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </InputGroup>
        </div>
        <TabsContent value="facts">
          <Facts matches={matches} />
        </TabsContent>
        <TabsContent value="episodes">
          <Episodes matches={matches} />
        </TabsContent>
      </Tabs>
    </Page>
  )
}

type Matches = (...texts: string[]) => boolean

function Nothing({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
      {action && <EmptyContent>{action}</EmptyContent>}
    </Empty>
  )
}

const noMatch = <Nothing title="No match">Try a different word.</Nothing>

function Facts({ matches }: { matches: Matches }) {
  const { data: facts, error, reload } = useQuery('profile', api.getProfile)
  const [editing, setEditing] = useState<ProfileFact>()
  const [deleting, setDeleting] = useState<ProfileFact>()

  if (!facts) {
    return error ? <ErrorState title="Could not load your profile" error={error} onRetry={reload} /> : <LoadingState />
  }
  if (facts.length === 0) {
    return (
      <Nothing
        title="The coach knows nothing about you yet"
        action={<AskButton prompt="My goal is ">Tell the coach your goal</AskButton>}
      >
        Tell the coach your goals, injuries, and equipment. The facts show here.
      </Nothing>
    )
  }

  const visible = facts.filter((f) => matches(f.category, f.key.replaceAll('_', ' '), f.value))
  if (visible.length === 0) return noMatch
  const categories = [...new Set(visible.map((f) => f.category))].sort()

  const remove = async (fact: ProfileFact) => {
    try {
      await api.deleteProfileFact(fact.id)
      refresh('profile')
    } catch (err) {
      toast.error('Could not delete the fact.', { description: (err as Error).message })
    }
  }

  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      {categories.map((category) => (
        <Card key={category} size="sm">
          <CardHeader>
            <CardTitle>
              <h2>{capitalize(category)}</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y">
              {visible
                .filter((f) => f.category === category)
                .map((fact) => (
                  <li key={fact.id} className="flex items-start gap-2 py-2">
                    <div className="min-w-0 flex-1 break-words">
                      <p className="text-muted-foreground">
                        {capitalize(fact.key)}
                        {fact.source === 'agent_inferred' && ' (the coach assumed this)'}
                      </p>
                      <p className="font-medium">{fact.value}</p>
                    </div>
                    <Button variant="ghost" size="icon" aria-label={`Edit ${capitalize(fact.key)}`} onClick={() => setEditing(fact)}>
                      <Pencil />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${capitalize(fact.key)}`} onClick={() => setDeleting(fact)}>
                      <Trash2 />
                    </Button>
                  </li>
                ))}
            </ul>
          </CardContent>
        </Card>
      ))}
      {editing && (
        <EditDialog
          title={`Edit ${capitalize(editing.key).toLowerCase()}`}
          description="The coach uses the new value from the next reply."
          value={editing.value}
          onClose={() => setEditing(undefined)}
          onSave={async (value) => {
            await api.updateProfileFact(editing.id, value)
            refresh('profile')
          }}
        />
      )}
      <ConfirmDelete
        open={Boolean(deleting)}
        onOpenChange={() => setDeleting(undefined)}
        title="Delete this fact?"
        description={`The coach forgets "${deleting?.value ?? ''}". You cannot undo this.`}
        onConfirm={() => deleting && remove(deleting)}
      />
    </div>
  )
}

function Episodes({ matches }: { matches: Matches }) {
  const { data: episodes, error, reload } = useQuery('episodes', api.getEpisodes)

  if (!episodes) {
    return error ? <ErrorState title="Could not load the memories" error={error} onRetry={reload} /> : <LoadingState />
  }
  if (episodes.length === 0) {
    return <Nothing title="No memories yet">After each chat, the coach keeps a short memory of it here.</Nothing>
  }
  const visible = episodes.filter((e) => matches(e.content))
  if (visible.length === 0) return noMatch

  return (
    <ul className="grid gap-3">
      {visible.map((episode) => (
        <li key={episode.id}>
          <Card size="sm">
            <CardContent className="gap-1">
              <time dateTime={episode.createdAt} className="text-muted-foreground">
                {formatDateTime(episode.createdAt)}
              </time>
              <p className="break-words whitespace-pre-line">{episode.content}</p>
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  )
}
