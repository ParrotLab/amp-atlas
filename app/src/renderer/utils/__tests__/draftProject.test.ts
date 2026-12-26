import { expect, it } from 'vitest'
import { keyOf, projectIn, withProject } from '../draftProject'

const project = { system: 'kitchen', path: 'work/projects/earlier-ovens', title: 'Start the ovens (all three)' }

it('says which project a draft in another system is for, once, and reads it back', () => {
  const sent = withProject('New opening steps.', project)
  expect(sent).toMatch(/^New opening steps\.\n\nProject: /)
  expect(projectIn(sent)).toBe(keyOf(project))
  expect(withProject(sent, project)).toBe(sent)
  expect(withProject('Just this', undefined)).toBe('Just this')
  expect(projectIn('Project: none of these')).toBeNull()
})
