import { NextResponse } from 'next/server'

// WakaTime stopped accepting API keys outside editor plugins, so this reads the
// public all-time stats instead. They need no credentials, as long as the profile
// keeps its coding activity public (wakatime.com/settings/profile).
const WAKATIME_USER = 'jere67'
const STATS_URL = `https://wakatime.com/api/v1/users/@${WAKATIME_USER}/stats/all_time`

// WakaTime recalculates all-time stats at most a few times a day.
export const revalidate = 3600

export async function GET() {
  try {
    const response = await fetch(STATS_URL, { next: { revalidate } })

    if (!response.ok) {
      throw new Error(`WakaTime API responded with ${response.status} ${response.statusText}`)
    }

    const { data } = await response.json()
    // Matches the lifetime total on the WakaTime dashboard, which counts "Other" too.
    const totalSeconds = Number(data?.total_seconds_including_other_language ?? data?.total_seconds)
    if (!Number.isFinite(totalSeconds)) {
      throw new Error('WakaTime stats response had no total')
    }

    return NextResponse.json({ total_seconds: totalSeconds })
  } catch (error) {
    console.error('Error fetching WakaTime data:', error)
    return NextResponse.json({ error: 'Failed to fetch coding hours.' }, { status: 500 })
  }
}
