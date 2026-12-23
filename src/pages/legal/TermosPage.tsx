import { Link } from 'react-router-dom'
import { LayoutLegal, Seccao } from './comum'
import { ENTIDADE } from './constantes'

const INDICE: [string, string][] = [
  ['objecto', 'Objecto e aceitação'],
  ['definicoes', 'Definições'],
  ['conta', 'Conta e registo'],
  ['trial', 'Período de teste'],
  ['licencas', 'Licenças e dispositivos'],
  ['obrigacoes', 'Obrigações da instituição'],
  ['uso', 'Utilização aceitável'],
  ['dados', 'Dados e propriedade'],
  ['disponibilidade', 'Disponibilidade e suporte'],
  ['pagamento', 'Preço e pagamento'],
  ['suspensao', 'Suspensão e cessação'],
  ['responsabilidade', 'Responsabilidade'],
  ['propriedade', 'Propriedade intelectual'],
  ['alteracoes', 'Alterações'],
  ['lei', 'Lei aplicável e litígios'],
  ['contactos', 'Contactos'],
]

export default function TermosPage() {
  return (
    <LayoutLegal titulo="Termos e Condições" indice={INDICE}>
      <Seccao id="objecto" titulo="1. Objecto e aceitação">
        <p>
          Estes Termos e Condições regulam o acesso e a utilização da plataforma <strong>Phakiti</strong>, um software
          disponibilizado como serviço (SaaS) para a gestão de operações de microcrédito em Moçambique, explorado por{' '}
          {ENTIDADE.nome}, NUIT {ENTIDADE.nuit}, com sede em {ENTIDADE.sede} (“Phakiti”, “nós”).
        </p>
        <p>
          Ao criar uma conta e marcar a caixa “Li e aceito”, declara que leu, compreendeu e aceita estes Termos e a{' '}
          <Link to="/privacidade" className="text-primary hover:underline">
            Política de Privacidade
          </Link>
          , em nome próprio e da instituição que representa, e que tem poderes para a vincular.
        </p>
      </Seccao>

      <Seccao id="definicoes" titulo="2. Definições">
        <ul>
          <li>
            <strong>Instituição:</strong> a pessoa colectiva (operador de microcrédito ou outra entidade de crédito)
            registada na plataforma.
          </li>
          <li>
            <strong>Utilizador:</strong> pessoa singular com acesso à conta da instituição (administrador, gestor,
            oficial de crédito, caixa, contabilista, auditor ou responsável de reclamações).
          </li>
          <li>
            <strong>Clientes finais:</strong> pessoas e grupos a quem a instituição concede crédito e cujos dados regista
            na plataforma.
          </li>
          <li>
            <strong>Licença:</strong> direito de utilização atribuído a cada utilizador, durante o período de teste ou
            mediante pagamento.
          </li>
        </ul>
      </Seccao>

      <Seccao id="conta" titulo="3. Conta e registo">
        <ul>
          <li>O registo exige dados verdadeiros, completos e actualizados, incluindo o NUIT e o número de registo da instituição no Banco de Moçambique.</li>
          <li>Quem cria a conta torna-se administrador da instituição e é responsável por gerir os restantes utilizadores e respectivos perfis.</li>
          <li>As credenciais são pessoais e intransmissíveis. O utilizador deve manter a palavra-passe em segredo e comunicar de imediato qualquer uso não autorizado.</li>
          <li>Podemos recusar ou cancelar registos com dados falsos ou de entidades sem habilitação legal para a actividade.</li>
        </ul>
      </Seccao>

      <Seccao id="trial" titulo="4. Período de teste">
        <ul>
          <li>Cada instituição tem um período de teste gratuito de <strong>45 dias</strong>, contado a partir da conclusão dos dados da instituição no primeiro acesso.</li>
          <li>São enviados avisos na aplicação aos 30, 15, 5, 3 e 1 dias do fim do teste.</li>
          <li>
            Terminado o teste sem licença paga, deixa de ser possível registar novas operações.{' '}
            {/* TODO(confirmar): período de leitura/exportação após o fim do teste */}O acesso para consulta e exportação dos
            dados mantém-se durante um período a definir, não inferior a 30 dias.
          </li>
        </ul>
      </Seccao>

      <Seccao id="licencas" titulo="5. Licenças e dispositivos">
        <ul>
          <li>A licença é <strong>por utilizador</strong>. Cada utilizador pode registar no máximo <strong>1 computador, 2 telemóveis e 1 tablet</strong>.</li>
          <li>O acesso só é permitido a partir de dispositivos registados. O administrador pode aprovar, revogar e libertar vagas de dispositivos.</li>
          <li>É proibido partilhar contas entre pessoas ou contornar o limite de dispositivos.</li>
        </ul>
      </Seccao>

      <Seccao id="obrigacoes" titulo="6. Obrigações da instituição">
        <p>A instituição é a única responsável pela sua actividade de crédito e compromete-se a:</p>
        <ul>
          <li>Estar devidamente registada e autorizada pelo Banco de Moçambique e cumprir a regulamentação aplicável aos operadores de microcrédito.</li>
          <li>Definir as suas próprias taxas, encargos, prazos e condições de crédito, e informar correctamente os clientes finais (incluindo a ficha de informação do crédito).</li>
          <li>Recolher e tratar os dados dos clientes finais com fundamento legal, informá-los sobre esse tratamento e respeitar os seus direitos.</li>
          <li>Verificar a autenticidade dos documentos carregados (BI, NUIT, declarações, garantias e comprovativos de pagamento).</li>
          <li>Manter o livro de reclamações e cumprir os prazos de resposta e de reporte exigidos por lei.</li>
        </ul>
        <p>
          O Phakiti é uma ferramenta de apoio à gestão: os cálculos, alertas e relatórios <strong>não constituem
          aconselhamento jurídico, financeiro ou fiscal</strong> e não substituem a verificação pela instituição.
        </p>
      </Seccao>

      <Seccao id="uso" titulo="7. Utilização aceitável">
        <p>Não é permitido:</p>
        <ul>
          <li>Usar a plataforma para actividades ilícitas, incluindo branqueamento de capitais, financiamento do terrorismo ou concessão de crédito sem habilitação.</li>
          <li>Carregar conteúdos ilegais, ofensivos ou que violem direitos de terceiros.</li>
          <li>Tentar aceder a dados de outras instituições, testar vulnerabilidades sem autorização, ou interferir com o funcionamento do serviço.</li>
          <li>Copiar, revender ou sublicenciar a plataforma.</li>
        </ul>
      </Seccao>

      <Seccao id="dados" titulo="8. Dados e propriedade">
        <ul>
          <li>Os dados registados pela instituição (clientes, empréstimos, pagamentos, documentos) <strong>pertencem à instituição</strong>.</li>
          <li>Relativamente aos dados dos clientes finais, a instituição é a responsável pelo tratamento e o Phakiti actua por conta dela, nos termos da Política de Privacidade.</li>
          <li>Os dados de cada instituição estão isolados dos de outras instituições. As operações financeiras ficam registadas de forma não alterável, com histórico de auditoria.</li>
          <li>A instituição pode exportar os seus dados durante a vigência da conta e no período previsto após a cessação.</li>
        </ul>
      </Seccao>

      <Seccao id="disponibilidade" titulo="9. Disponibilidade e suporte">
        <ul>
          <li>Empenhamo-nos em manter o serviço disponível de forma contínua, mas podem ocorrer interrupções por manutenção, falhas de terceiros (alojamento, rede, energia) ou motivos de força maior.</li>
          <li>A aplicação pode funcionar parcialmente sem ligação à internet; os dados são sincronizados quando a ligação é restabelecida.</li>
          <li>Fazemos cópias de segurança regulares. A instituição deve, ainda assim, exportar periodicamente os dados essenciais.</li>
        </ul>
      </Seccao>

      <Seccao id="pagamento" titulo="10. Preço e pagamento">
        <ul>
          <li>Após o período de teste, a utilização depende do pagamento das licenças segundo o plano escolhido, com preços em Meticais (MZN).</li>
          <li>{/* TODO(confirmar): planos, periodicidade, IVA e meios de pagamento */}Os pagamentos são feitos por transferência bancária, com comprovativo carregado na plataforma.</li>
          <li>A falta de pagamento pode levar à suspensão do registo de novas operações, mantendo-se o acesso de consulta durante o período previsto.</li>
        </ul>
      </Seccao>

      <Seccao id="suspensao" titulo="11. Suspensão e cessação">
        <ul>
          <li>A instituição pode cancelar a conta a qualquer momento, sem prejuízo dos valores já devidos.</li>
          <li>Podemos suspender ou cessar o acesso em caso de violação grave destes Termos, uso ilícito, falta de pagamento, ou por determinação de autoridade competente, com aviso prévio sempre que possível.</li>
          <li>{/* TODO(confirmar): prazos de conservação legal */}Após a cessação, os dados são conservados pelo prazo necessário ao cumprimento de obrigações legais e depois eliminados ou anonimizados.</li>
        </ul>
      </Seccao>

      <Seccao id="responsabilidade" titulo="12. Responsabilidade">
        <ul>
          <li>Não somos responsáveis por decisões de crédito, perdas resultantes de incumprimento de clientes finais, nem por dados incorrectos introduzidos pelos utilizadores.</li>
          <li>Na medida permitida por lei, a nossa responsabilidade total fica limitada ao valor pago pela instituição nos 12 meses anteriores ao facto que lhe deu origem.</li>
          <li>Esta limitação não se aplica em caso de dolo ou culpa grave, nem afasta direitos que a lei não permita excluir.</li>
        </ul>
      </Seccao>

      <Seccao id="propriedade" titulo="13. Propriedade intelectual">
        <p>
          O software, a marca Phakiti, o design e a documentação são propriedade da entidade exploradora ou dos seus
          licenciadores. A instituição recebe apenas um direito de utilização, não exclusivo e intransmissível, enquanto a
          conta estiver activa.
        </p>
      </Seccao>

      <Seccao id="alteracoes" titulo="14. Alterações">
        <p>
          Podemos alterar estes Termos. As alterações relevantes são comunicadas na plataforma com pelo menos 15 dias de
          antecedência. Continuar a usar o serviço após essa data significa aceitar a nova versão.
        </p>
      </Seccao>

      <Seccao id="lei" titulo="15. Lei aplicável e litígios">
        <p>
          {/* TODO(confirmar): foro e mecanismo de resolução de litígios */}
          Estes Termos regem-se pela lei da República de Moçambique. Os litígios são resolvidos preferencialmente por acordo;
          não sendo possível, é competente o foro da cidade de Maputo.
        </p>
      </Seccao>

      <Seccao id="contactos" titulo="16. Contactos">
        <p>
          Para questões sobre estes Termos: {ENTIDADE.email} · {ENTIDADE.sede}.
        </p>
      </Seccao>
    </LayoutLegal>
  )
}
