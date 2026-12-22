import { Hero } from '../components/hero.tsx'

export default function NotFound() {
  return (
    <Hero lines={['If you followed a server’s link, it was replaced or turned off. Ask someone who manages the server to run /webpage in Discord for the current one.']}>
      <h1>This page isn’t here</h1>
    </Hero>
  )
}
