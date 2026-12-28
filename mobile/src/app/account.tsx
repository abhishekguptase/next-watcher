import { router } from 'expo-router'
import { Auth } from './login'

/** Logging in from inside the app, for someone who started without an account. */
export default function Account() { return <Auth onClose={() => router.back()} /> }
