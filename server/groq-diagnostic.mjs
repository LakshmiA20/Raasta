
import OpenAI from 'openai'
import { RESPONSE_SCHEMA, INSTRUCTIONS } from './openAIProvider.mjs'

const client = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: 'https://api.groq.com/openai/v1',
  maxRetries: 0
})

async function test(name, instructions, input) {
  console.log(`\nTesting: ${name}`)

  try {
    const result = await client.chat.completions.create({
      model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
      messages: [
        { role: 'system', content: instructions },
        { role: 'user', content: JSON.stringify(input) }
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'raasta_conversation',
          strict: true,
          schema: RESPONSE_SCHEMA
        }
      },
      max_tokens: 500
    })

    console.log('SUCCESS:', result.choices?.[0]?.message?.content)
  } catch (error) {
    console.log('FAILED:', {
      status: error.status,
      code: error.code,
      message: error.message,
      failedGeneration: error.error?.failed_generation
    })
  }
}

const input = {
  latestUserMessage: 'What does this step mean?',
  language: 'en-IN',
  interactionMode: 'typed',
  recentConversation: [],
  journey: {
    id: 'bank-address-update',
    title: 'Update bank address',
    description: 'Guide for updating a bank address',
    status: 'active',
    currentStepId: 'step-1',
    steps: [{
      id: 'step-1',
      title: 'Contact your bank',
      description: 'Understand the bank address update process',
      status: 'current',
      instructions: ['Contact your bank through its official channel']
    }]
  }
}

for (let i = 1; i <= 5; i++) {
  await test(
    `Raasta instructions — attempt ${i}`,
    INSTRUCTIONS,
    input
  )
}
