using UnityEngine;

public class Health : MonoBehaviour
{
    [SerializeField] private float maxHealth = 100f;
    public float CurrentHealth { get; private set; }

    private void Awake()
    {
        CurrentHealth = maxHealth;
    }

    public void TakeDamage(float damage)
    {
        CurrentHealth = Mathf.Max(0f, CurrentHealth - damage);
        if (CurrentHealth <= 0f)
            Die();
    }

    public void Restore()
    {
        CurrentHealth = maxHealth;
    }

    private void Die()
    {
        if (CompareTag("Player"))
        {
            ThroneWarGame.Instance.RestartAfterDelay();
            gameObject.SetActive(false);
        }
        else
        {
            ThroneWarGame.Instance.RegisterEnemyDefeated();
            Destroy(gameObject);
        }
    }
}
