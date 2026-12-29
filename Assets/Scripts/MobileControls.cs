using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

public class MobileControls : MonoBehaviour
{
    private PlayerController player;
    private RectTransform joystickBase;
    private RectTransform joystickHandle;
    private int joystickFingerId = -1;
    private Vector2 joystickCenter;

    public void Configure(PlayerController target, RectTransform baseRect, RectTransform handleRect)
    {
        player = target;
        joystickBase = baseRect;
        joystickHandle = handleRect;
    }

    private void Update()
    {
        if (player == null)
            return;

        for (int i = 0; i < Input.touchCount; i++)
        {
            Touch touch = Input.GetTouch(i);
            if (touch.phase == TouchPhase.Began &&
                touch.position.x < Screen.width * 0.5f &&
                joystickFingerId < 0)
            {
                joystickFingerId = touch.fingerId;
                joystickCenter = RectTransformUtility.WorldToScreenPoint(null, joystickBase.position);
            }

            if (touch.fingerId == joystickFingerId)
            {
                Vector2 delta = touch.position - joystickCenter;
                float radius = joystickBase.sizeDelta.x * 0.5f;
                Vector2 clamped = Vector2.ClampMagnitude(delta, radius);
                joystickHandle.anchoredPosition = clamped;
                player.SetMoveDirection(clamped / radius);

                if (touch.phase == TouchPhase.Ended || touch.phase == TouchPhase.Canceled)
                {
                    joystickFingerId = -1;
                    joystickHandle.anchoredPosition = Vector2.zero;
                    player.SetMoveDirection(Vector2.zero);
                }
            }
        }
    }
}
