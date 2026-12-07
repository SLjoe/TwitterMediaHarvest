/*
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */
import { AWSCredentialRepository } from '#infra/repositories/awsCredential'
import { ApiClient as AwsApiClient } from '#libs/AWSClientApi'
import { ApiClient as XApiClient } from '#libs/XApi'
import { getVersion } from '#utils/runtime'
import { AWSCredentailToCognitoIdentityCredentials } from '../mappers/awsCredential'
import { syncWebExtStorage } from './proxy'

const makeAwsClient = () => {
  const identityPoolId = process.env['IDENTITY_POOL_ID']?.trim()
  const region = process.env['IDENTITY_POOL_REGION']?.trim()
  const apiKey = process.env['API_KEY']?.trim()
  const hostName = process.env['API_HOSTNAME']?.trim()
  if (!identityPoolId || !region || !apiKey || !hostName) return

  const awsCredentialRepo = new AWSCredentialRepository(syncWebExtStorage, {
    identityPoolId,
    region,
  })
  return new AwsApiClient({
    apiKey,
    clientVersion: getVersion(),
    hostName,
    region: 'ap-northeast-1',
    credentials: async () => {
      const credential = await awsCredentialRepo.get()
      return AWSCredentailToCognitoIdentityCredentials(credential)
    },
  })
}

export const awsClient = makeAwsClient()
export const xApiClient = new XApiClient({ timeout: 10000 })
