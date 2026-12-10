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
    cy.contains('button', 'Contact').click()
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
  cy.contains('button', 'Back to chat').click()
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

it('groups citations from the same role and shows its dates once', () => {
  cy.fixture('default/profile.json').then(profile => {
    const job = profile.experience.find(entry => entry.id === 'intuit')
    const prefix = `${profile.name} worked as ${job.title} at ${job.company}, ${job.startDate} to ${job.endDate}. `
    const highlights = job.highlights.slice(0, 2)
    cy.intercept('POST', chat, {
      body: {
        message: 'Saul built React experiences at Intuit.',
        citations: highlights.map((highlight, index) => ({
          chunkId: `default:experience:intuit:${index}`,
          sourceId: 'experience:intuit',
          documentVersion: 'test',
          title: `${job.company} — ${job.title}`,
          text: prefix + highlight,
        })),
      },
    })

    cy.visit('/')
    cy.contains('button', 'What has Saul built with React?').click()
    cy.get('[aria-label="Answer sources"]').within(() => {
      cy.get('summary').should('have.length', 1)
        .and('contain.text', `${job.startDate} – ${job.endDate}`).click()
      cy.get('blockquote').should('have.length', 2).each(($quote, index) => {
        expect($quote.text()).to.equal(highlights[index])
      })
    })
  })
})

it('shows the thinking indicator until the chat answer arrives', () => {
  let respond
  cy.intercept('POST', chat, req => new Cypress.Promise(resolve => {
    respond = () => {
      req.reply({ message: 'Saul built React experiences at Intuit.', citations: [] })
      resolve()
    }
  }))
  cy.viewport(375, 667)
  cy.visit('/')
  cy.contains('button', 'What has Saul built with React?').click()
  cy.contains('[role="status"]', 'Thinking…').should('be.visible')
  cy.contains('button', 'Send').should('be.disabled')
  cy.then(() => respond())
  cy.contains('[role="log"]', 'Saul built React experiences at Intuit.').should('be.visible')
  cy.contains('[role="status"]', 'Thinking…').should('not.exist')
})

it('opens the CV directly and returns to chat on mobile', () => {
  cy.viewport(375, 667)
  cy.visit('/')
  cy.contains('button', 'Explore').click()
  cy.contains('button', 'Full CV').should('be.visible').click()
  cy.location('pathname').should('equal', '/cv')
  cy.contains('button', 'Back to chat').should('be.visible')
  cy.contains('a', 'Download résumé (PDF)').should('be.visible')
  cy.get('.experience').find('.job').should('have.length', 4)
  cy.get('.cv').then(([$cv]) => {
    expect($cv.scrollHeight).to.be.greaterThan($cv.clientHeight)
    expect($cv.scrollWidth).to.equal($cv.clientWidth)
  })
  cy.get('.titlebar').within(() => {
    cy.contains('button', 'Contact').should('be.visible')
    cy.get('[aria-label="CV actions"]').should('not.exist')
  })
  cy.get('.cv').scrollTo('bottom')
  cy.get('footer [aria-label="CV actions"]').within(() => {
    cy.contains('a', 'Download résumé (PDF)').should('be.visible')
    cy.contains('button', 'Back to chat').should('be.visible').click()
  })
  cy.location('pathname').should('equal', '/')
})

it('opens About and meeting pages from Explore Saul and supports browser navigation', () => {
  cy.viewport(375, 667)
  cy.visit('/')
  cy.contains('button', 'Explore').click()
  cy.contains('button', 'About me').click()
  cy.location('pathname').should('equal', '/about')
  cy.contains('h1', 'About me').should('be.visible')
  cy.get('img[alt="Saul holding his dog outdoors"]').should('be.visible')
    .and(($image) => expect($image[0].naturalWidth).to.be.greaterThan(0))
  cy.go('back')
  cy.contains('button', 'Explore').click()
  cy.contains('button', 'Request a meeting').click()
  cy.location('pathname').should('equal', '/meet')
  cy.reload()
  cy.contains('h1', 'Request a meeting').should('be.visible')
  cy.contains('a', 'Email Saul').should('have.attr', 'href', 'mailto:sauldanielsg@gmail.com?subject=Meeting%20request')
  cy.contains('button', 'Back to chat').click()
  cy.location('pathname').should('equal', '/')
})

for (const [action, label, page] of [
  ['suggest_about', 'About Saul', '/about'],
  ['suggest_meeting', 'Request a meeting', '/meet'],
]) {
  it(`opens ${page} only after the visitor clicks the chat suggestion`, () => {
    cy.intercept('POST', chat, { message: 'Here is a page that can help.', action, citations: [] })
    cy.visit('/')
    cy.get(input).type('Where can I learn more?{enter}')
    cy.contains('[role="log"] button', label).should('be.visible')
    cy.location('pathname').should('equal', '/')
    cy.contains('[role="log"] button', label).click()
    cy.location('pathname').should('equal', page)
    cy.contains('button', 'Back to chat').click()
    cy.contains('[role="log"] button', label).should('be.visible')
  })
}

it('sends a contextual follow-up in chat before offering the meeting page', () => {
  const followUp = 'How can I request an intro call with Saul?'
  cy.intercept('POST', chat, (request) => {
    if (request.body.message === 'We’re hiring a full-stack engineer.') {
      request.reply({ message: 'Saul has full-stack experience.', action: 'ask_meeting', citations: [] })
      return
    }
    expect(request.body.message).to.equal(followUp)
    request.reply({ message: 'Saul reviews requests before confirming.', action: 'suggest_meeting', citations: [] })
  })
  cy.visit('/')
  cy.get(input).type('We’re hiring a full-stack engineer.{enter}')
  cy.contains('[role="log"] button', followUp).click()
  cy.contains('[role="log"]', followUp).should('be.visible')
  cy.contains('[role="log"]', 'Saul reviews requests before confirming.').should('be.visible')
  cy.location('pathname').should('equal', '/')
  cy.contains('[role="log"] button', followUp).should('not.exist')
  cy.contains('[role="log"] button', 'Request a meeting').click()
  cy.location('pathname').should('equal', '/meet')
})
