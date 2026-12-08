/// <reference types="cypress" />

const chat = '/api/v1/chat'
const input = '[aria-label="Your message"]'
const pdf = 'Saul_Silva_Resume_Full_Stack.pdf'

beforeEach(() => {
  cy.intercept('GET', '/api/v1/profile', { fixture: 'default/profile.json' })
  // Unmatched chat requests must never reach a developer's live Gemini backend.
  cy.intercept('POST', chat, () => { throw new Error('Unexpected chat request') })
})

for (const [width, height] of [[1280, 800], [375, 667]]) {
  it(`opens the shared CV, downloads the PDF, and shows contact links at ${width}px`, () => {
    cy.viewport(width, height)
    cy.visit('/cv')
    cy.contains('article h1', 'Saul').should('be.visible')
    cy.reload()
    cy.contains('a', 'Download résumé (PDF)').click()
    cy.readFile(`${Cypress.config('downloadsFolder')}/${pdf}`, 'base64')
      .then(download => cy.readFile(`public/${pdf}`, 'base64').should('equal', download))
    cy.contains('button', 'Contact Saul').click()
    cy.get('#contact-links:popover-open').within(() => {
      cy.get('[href^="mailto:"]').should('be.visible').and('contain', 'preferred')
      cy.get('[href^="tel:"]').should('be.visible')
      cy.get('[href^="https://www.linkedin.com/"]').should('be.visible')
    })
  })
}

it('keeps the conversation and its source when returning from the CV', () => {
  const question = 'What has Saul built with React?'
  const passage = 'Built a React component library at Intuit.'
  cy.intercept('POST', chat, req => {
    if (req.body.message === question) {
      req.reply({ message: passage, citations: [{
        chunkId: 'test:intuit', sourceId: 'experience:intuit', documentVersion: 'test',
        title: 'Intuit', text: passage,
      }] })
    } else {
      expect(req.body.message).to.equal('Show my CV')
      expect(req.body.history).to.deep.include({ role: 'user', content: question })
      req.reply({ message: 'Here is the full resume.', action: 'show_resume', citations: [] })
    }
  })
  cy.visit('/')
  cy.contains('button', question).click()
  cy.contains('summary', 'Intuit').click()
  cy.contains('blockquote', passage).should('be.visible')
  cy.get(input).type('Show my CV{enter}')
  cy.location('pathname').should('equal', '/cv')
  cy.contains('button', 'Continue conversation').click()
  cy.location('pathname').should('equal', '/')
  cy.contains('[role="log"]', question).should('be.visible')
  cy.contains('summary', 'Intuit').click()
  cy.contains('blockquote', passage).should('be.visible')
})

it('shows the recharge screen during a visitor cooldown and enables it again', () => {
  cy.clock()
  cy.intercept('POST', chat, {
    statusCode: 429, headers: { 'Retry-After': '60' },
    body: { detail: { error: 'VISITOR_COOLDOWN' } },
  })
  cy.visit('/')
  cy.get(input).type('Hello{enter}')
  cy.contains('[role="status"]', 'power nap').should('be.visible')
  cy.contains('h1', 'Recharging').should('be.visible')
  cy.contains('button', 'Back to chat').click()
  cy.get(input).should('be.disabled')
  cy.get('[role="log"]').should('be.visible')
  cy.tick(60000)
  cy.get(input).should('be.enabled')
})

it('opens the CV during daily exhaustion without another chat request', () => {
  cy.intercept('POST', chat, {
    statusCode: 429, body: { detail: { error: 'DAILY_LIMIT_REACHED' } },
  }).as('quota')
  cy.visit('/')
  cy.get(input).type('Hello{enter}')
  cy.contains('h1', 'Recharging').should('be.visible')
  cy.contains('button', 'Open full CV').click()
  cy.contains('article h1', 'Saul').should('be.visible')
  cy.get('@quota.all').should('have.length', 1)
})

it('keeps the final successful answer visible during cooldown', () => {
  cy.clock()
  cy.intercept('POST', chat, {
    headers: { 'X-Questions-Remaining': '0', 'X-Question-Reset-After': '60' },
    body: { message: 'Saul built Python data pipelines at Intuit.', citations: [] },
  })
  cy.visit('/')
  cy.get(input).type('What Python experience does Saul have?{enter}')
  cy.contains('[role="log"]', 'Saul built Python data pipelines at Intuit.').should('be.visible')
  cy.contains('[role="status"]', 'Ask me again at').should('be.visible')
  cy.contains('h1', 'Recharging').should('not.exist')
  cy.get(input).should('be.disabled')
  cy.tick(60000)
  cy.get(input).should('be.enabled')
})

it('offers the CV when the gateway times out', () => {
  cy.intercept('POST', chat, { statusCode: 504, body: 'Gateway Timeout' }).as('gatewayTimeout')
  cy.visit('/')
  cy.get(input).type('Hello{enter}')
  cy.contains('[role="alert"]', 'Try again in a moment').should('be.visible')
  cy.contains('button', 'Open full CV').click()
  cy.location('pathname').should('equal', '/cv')
  cy.contains('article h1', 'Saul').should('be.visible')
  cy.get('@gatewayTimeout.all').should('have.length', 1)
})
