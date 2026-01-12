import { X, AlertCircle, CheckCircle, Info } from "lucide-react";
import { useCanvasStore, type Notification } from "../stores/canvasStore";

const iconMap = {
  error: AlertCircle,
  success: CheckCircle,
  info: Info,
};

const colorMap = {
  error: {
    bg: "bg-red-500/10",
    border: "border-red-500/30",
    icon: "text-red-500",
    text: "text-red-100",
  },
  success: {
    bg: "bg-green-500/10",
    border: "border-green-500/30",
    icon: "text-green-500",
    text: "text-green-100",
  },
  info: {
    bg: "bg-blue-500/10",
    border: "border-blue-500/30",
    icon: "text-blue-500",
    text: "text-blue-100",
  },
};

function NotificationItem({ notification }: { notification: Notification }) {
  const removeNotification = useCanvasStore((state) => state.removeNotification);
  const Icon = iconMap[notification.type];
  const colors = colorMap[notification.type];

  return (
    <div
      className={`notification-enter flex items-start gap-3 p-3 rounded-lg border ${colors.bg} ${colors.border} shadow-lg backdrop-blur-sm max-w-sm`}
    >
      <Icon className={`w-5 h-5 flex-shrink-0 ${colors.icon}`} />
      <div className="flex-1 min-w-0">
        <p className={`text-sm ${colors.text}`}>{notification.message}</p>
        {notification.frameId && (
          <p className="text-xs text-text-muted mt-1">Frame: {notification.frameId}</p>
        )}
      </div>
      <button
        onClick={() => removeNotification(notification.id)}
        className="p-0.5 text-text-muted hover:text-text-primary transition-colors"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

export default function NotificationToast() {
  const notifications = useCanvasStore((state) => state.notifications);

  if (notifications.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2">
      {notifications.map((notification) => (
        <NotificationItem key={notification.id} notification={notification} />
      ))}
    </div>
  );
}
