// Test only: stops React's development build from recording a stack trace for every element. It
// records up to 10,000 a second, for the code locations in its warnings, and rendering App makes
// thousands, so that was the largest single cost of the tests that render it. React then uses its
// own path for elements past that count: the same render and the same warnings, whose stacks no
// longer name the line that made the element. To see those lines, run a test with
// REACT_OWNER_STACKS=1.
import * as React from 'react'

interface ElementStackBudget {
  recentlyCreatedOwnerStacks?: number
}

// React has no setting for this (19.3.1). When an upgrade renames either name, nothing here applies
// and the tests are only slower.
const internals = (React as unknown as Record<string, ElementStackBudget | undefined>)
  .__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE

if (internals?.recentlyCreatedOwnerStacks !== undefined && !process.env.REACT_OWNER_STACKS) {
  Object.defineProperty(internals, 'recentlyCreatedOwnerStacks', {
    get: () => Number.POSITIVE_INFINITY,
    // React sets it back to 0 each second.
    set: () => {},
  })
}
