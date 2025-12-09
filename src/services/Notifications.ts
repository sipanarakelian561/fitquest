import * as Notifications from 'expo-notifications';

/**
 * Send a local notification to the user
 */
export async function sendNotification(title: string, body: string): Promise<void> {
  try {
    const { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      const { status: newStatus } = await Notifications.requestPermissionsAsync();
      if (newStatus !== 'granted') {
        return; // User denied permissions
      }
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
      },
      trigger: null, // Send immediately
    });
  } catch (error) {
    console.warn('Failed to send notification:', error);
    // Silently fail - notifications are not critical
  }
}

