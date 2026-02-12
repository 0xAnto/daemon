import OpenAI from 'openai'

const MODEL = 'text-embedding-3-small'

export async function generateEmbedding(text: string): Promise<number[]> {
  if (!process.env.OPENAI_API_KEY) {
    console.warn('OPENAI_API_KEY not set, returning zero vector for embedding')
    return new Array(1536).fill(0)
  }

  try {
    const client = new OpenAI()
    const response = await client.embeddings.create({
      model: MODEL,
      input: text.slice(0, 8000),
    })

    return response.data[0].embedding
  } catch (err) {
    console.error('Embedding API error:', err)
    return new Array(1536).fill(0)
  }
}
