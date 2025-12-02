// Lightweight background task registration to satisfy iOS BGTaskScheduler identifiers.
// Requires: expo-task-manager and expo-background-fetch installed in the app build.
// The tasks are safe no-ops; they simply reschedule themselves.

const REFRESH_ID = 'com.austenbernal.fitquest.refresh';
const PROCESSING_ID = 'com.austenbernal.fitquest.processing';

export async function registerBackgroundTasks(): Promise<void> {
	// Dynamically import to avoid crashing if the modules are missing in dev.
	let TaskManager: any;
	let BackgroundFetch: any;
	try {
		// Use require inside try/catch to avoid type resolution at build time.
		// eslint-disable-next-line @typescript-eslint/no-var-requires
		TaskManager = require('expo-task-manager');
		// eslint-disable-next-line @typescript-eslint/no-var-requires
		BackgroundFetch = require('expo-background-fetch');
	} catch {
		// Modules not available (e.g., Expo Go). Skip silently.
		return;
	}

	const defineIfNeeded = (taskName: string) => {
		try {
			// If already defined, this will throw. We ignore and move on.
			TaskManager.defineTask(taskName, async () => {
				// No-op work; immediately signal new data.
				return BackgroundFetch.BackgroundFetchResult.NewData;
			});
		} catch {
			/* ignore */
		}
	};

	defineIfNeeded(REFRESH_ID);
	defineIfNeeded(PROCESSING_ID);

	const registerIfNeeded = async (taskName: string) => {
		try {
			const isRegistered = await BackgroundFetch.isRegisteredAsync(taskName);
			if (!isRegistered) {
				await BackgroundFetch.registerTaskAsync(taskName, {
					// iOS: BGAppRefresh. This still satisfies BGTask identifier validation.
					minimumInterval: 15 * 60, // 15 minutes
					stopOnTerminate: false,
					startOnBoot: true,
				});
			}
		} catch {
			/* ignore */
		}
	};

	await registerIfNeeded(REFRESH_ID);
	await registerIfNeeded(PROCESSING_ID);
}


