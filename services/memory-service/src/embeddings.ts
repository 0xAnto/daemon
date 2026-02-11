const OPENAI_API_URL = 'https://api.openai.com/v1/embeddings'
const MODEL = 'text-embedding-3-small'

export async function generateEmbedding(text: string): Promise<number[]> {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    // Return zero vector as fallback when no API key is set
    console.warn('OPENAI_API_KEY not set, returning zero vector for embedding')
    return new Array(1536).fill(0)
  }

  const response = await fetch(OPENAI_API_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: MODEL,
      input: text.slice(0, 8000), // Truncate to avoid token limits
    }),
  })

  if (!response.ok) {
    console.error('Embedding API error:', response.status, await response.text())
    return new Array(1536).fill(0)
  }

  const data = await response.json() as { data: { embedding: number[] }[] }
  return data.data[0].embedding
}
